import { Router } from "express";
import { Op, fn, col, literal } from "sequelize";
import { Contact, Lead, Task, Activity, Staff, Order, ReturnRequest, Review } from "../../models/index.js";
import { CONTACT_STAGES } from "../../models/Contact.js";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { istDayBounds, istDateKey } from "../../utils/time.js";

export const dashboardRouter = Router();

const DAY = 24 * 60 * 60 * 1000;
// created_at is stored in UTC; group by the calendar day in India.
const IST_DAY = literal("DATE(CONVERT_TZ(created_at, '+00:00', '+05:30'))");

async function dailyCounts(model, where, since) {
  const rows = await model.findAll({
    attributes: [[IST_DAY, "day"], [fn("COUNT", col("id")), "count"]],
    where: { ...where, createdAt: { [Op.gte]: since } },
    group: [IST_DAY],
    raw: true,
  });
  const map = {};
  for (const r of rows) map[String(r.day).slice(0, 10)] = Number(r.count);
  return map;
}

// Counts for a period and the equally long period before it, for trend arrows.
async function withPrevious(countFn, since, prevSince) {
  const [current, previous] = await Promise.all([
    countFn({ [Op.gte]: since }),
    countFn({ [Op.gte]: prevSince, [Op.lt]: since }),
  ]);
  return { current, previous };
}

dashboardRouter.get(
  "/admin/crm/dashboard",
  asyncHandler(async (req, res) => {
    const days = [7, 30, 90].includes(Number(req.query.days)) ? Number(req.query.days) : 30;
    const { start: todayStart, end: todayEnd } = istDayBounds();
    // Period = the last `days` India calendar days including today.
    const since = new Date(todayStart.getTime() - (days - 1) * DAY);
    const prevSince = new Date(since.getTime() - days * DAY);

    const [
      newProspects, enquiries, newSubscribers, converted,
      stageRows, sourceRows, topProducts, tasksOverdue, tasksToday,
      myTasks, attention, unassignedNew, recent, dailyLeads, dailyEnquiries, dailySubscribers,
    ] = await Promise.all([
      withPrevious((createdAt) => Contact.count({ where: { createdAt, isProspect: true } }), since, prevSince),
      withPrevious((createdAt) => Lead.count({ where: { type: "enquiry", createdAt } }), since, prevSince),
      withPrevious((createdAt) => Lead.count({ where: { type: "newsletter", createdAt } }), since, prevSince),
      withPrevious((createdAt) => Activity.count({ where: { type: "stage", createdAt, meta: { to: "converted" } } }), since, prevSince),
      Contact.findAll({ attributes: ["stage", [fn("COUNT", col("id")), "count"]], where: { isProspect: true }, group: ["stage"], raw: true }),
      Contact.findAll({
        attributes: ["source", [fn("COUNT", col("id")), "count"]],
        where: { createdAt: { [Op.gte]: since } },
        group: ["source"],
        order: [[literal("count"), "DESC"]],
        raw: true,
      }),
      Lead.findAll({
        attributes: ["productName", "productSlug", [fn("COUNT", col("id")), "count"]],
        where: { type: "enquiry", createdAt: { [Op.gte]: since } },
        group: ["productName", "productSlug"],
        order: [[literal("count"), "DESC"]],
        limit: 5,
        raw: true,
      }),
      Task.count({ where: { completedAt: null, dueAt: { [Op.lt]: todayStart } } }),
      Task.count({ where: { completedAt: null, dueAt: { [Op.gte]: todayStart, [Op.lt]: todayEnd } } }),
      // My open follow-ups due by the end of today (overdue first).
      Task.findAll({
        where: { completedAt: null, assignedToId: req.staff.id, dueAt: { [Op.lt]: todayEnd } },
        include: [{ model: Contact, as: "contact", attributes: ["id", "name", "phone", "email"] }],
        order: [["dueAt", "ASC"]],
        limit: 8,
      }),
      // New leads nobody has picked up yet, plus my own untouched new leads.
      Contact.findAll({
        where: {
          isProspect: true,
          stage: "new",
          [Op.or]: [{ assignedToId: null }, { assignedToId: req.staff.id }],
        },
        include: [
          { model: Staff, as: "assignedTo", attributes: ["id", "name"] },
          {
            model: Lead,
            as: "submissions",
            attributes: ["type", "productName", "productSlug", "message", "createdAt"],
            separate: true,
            order: [["createdAt", "DESC"]],
            limit: 1,
          },
        ],
        order: [["createdAt", "ASC"]],
        limit: 6,
      }),
      Contact.count({ where: { isProspect: true, stage: "new", assignedToId: null } }),
      Activity.findAll({
        include: [
          { model: Staff, as: "staff", attributes: ["id", "name"] },
          { model: Contact, as: "contact", attributes: ["id", "name", "email", "phone"] },
        ],
        order: [["createdAt", "DESC"], ["id", "DESC"]],
        limit: 10,
      }),
      dailyCounts(Contact, { isProspect: true }, since),
      dailyCounts(Lead, { type: "enquiry" }, since),
      dailyCounts(Lead, { type: "newsletter" }, since),
    ]);

    const byStage = Object.fromEntries(CONTACT_STAGES.map((s) => [s, 0]));
    for (const r of stageRows) byStage[r.stage] = Number(r.count);
    const closed = byStage.converted + byStage.lost;

    const daily = [];
    for (let i = 0; i < days; i++) {
      const key = istDateKey(new Date(since.getTime() + i * DAY));
      daily.push({ date: key, leads: dailyLeads[key] || 0, enquiries: dailyEnquiries[key] || 0, subscribers: dailySubscribers[key] || 0 });
    }

    res.json({
      days,
      totals: {
        newProspects,
        enquiries,
        newSubscribers,
        converted,
        // Of prospects whose outcome is decided, how many became customers.
        winRate: closed ? Math.round((byStage.converted / closed) * 100) : null,
      },
      daily,
      byStage,
      bySource: sourceRows.map((r) => ({ source: r.source, count: Number(r.count) })),
      topProducts: topProducts.map((r) => ({ name: r.productName, slug: r.productSlug, count: Number(r.count) })),
      tasks: { overdue: tasksOverdue, today: tasksToday },
      myTasks,
      attention,
      unassignedNew,
      recent,
    });
  })
);

// Small, cheap counts for the sidebar badges (polled by the admin shell).
dashboardRouter.get(
  "/admin/crm/badges",
  asyncHandler(async (req, res) => {
    const { end } = istDayBounds();
    const [myDue, newUnassigned, latestLead, toShip, returnsOpen, latestOrder, reviewsPending] = await Promise.all([
      Task.count({ where: { completedAt: null, assignedToId: req.staff.id, dueAt: { [Op.lt]: end } } }),
      Contact.count({ where: { isProspect: true, stage: "new", assignedToId: null } }),
      // Newest enquiry/message, so the admin can pop a "new lead" toast.
      Lead.findOne({
        where: { type: { [Op.in]: ["enquiry", "contact", "order_request"] } },
        attributes: ["id", "type", "name", "productName", "contactId", "createdAt"],
        order: [["id", "DESC"]],
      }),
      Order.count({ where: { status: { [Op.in]: ["placed", "confirmed", "packed"] } } }),
      ReturnRequest.count({ where: { status: "requested" } }),
      // Newest placed order, for a "new order" toast.
      Order.findOne({
        where: { status: { [Op.notIn]: ["pending_payment"] } },
        attributes: ["id", "number", "total", "currency", "paymentMethod", "shipTo"],
        order: [["id", "DESC"]],
      }),
      Review.count({ where: { status: "pending" } }),
    ]);
    res.json({
      reviewsPending,
      myDue,
      newUnassigned,
      latestLead,
      toShip,
      returnsOpen,
      latestOrder: latestOrder ? { id: latestOrder.id, number: latestOrder.number, total: latestOrder.total, currency: latestOrder.currency, paymentMethod: latestOrder.paymentMethod, name: latestOrder.shipTo?.fullName } : null,
    });
  })
);
