import { Router } from "express";
import { Op } from "sequelize";
import { Task, Contact, Staff } from "../../models/index.js";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { cleanString } from "../../utils/phone.js";
import { istDayBounds } from "../../utils/time.js";

export const tasksRouter = Router();

const INCLUDE = [
  { model: Contact, as: "contact", attributes: ["id", "name", "phone", "email", "stage"] },
  { model: Staff, as: "assignedTo", attributes: ["id", "name"] },
];


tasksRouter.get(
  "/admin/tasks",
  asyncHandler(async (req, res) => {
    const { scope = "mine", status = "open" } = req.query;
    const where = {};
    if (scope === "mine") where.assignedToId = req.staff.id;
    else if (/^\d+$/.test(scope)) where.assignedToId = Number(scope);

    const { start, end } = istDayBounds();
    if (status === "done") where.completedAt = { [Op.ne]: null };
    else {
      where.completedAt = null;
      if (status === "overdue") where.dueAt = { [Op.lt]: start };
      if (status === "today") where.dueAt = { [Op.gte]: start, [Op.lt]: end };
      if (status === "upcoming") where.dueAt = { [Op.gte]: end };
    }

    const tasks = await Task.findAll({
      where,
      include: INCLUDE,
      order: status === "done" ? [["completedAt", "DESC"]] : [["dueAt", "ASC"]],
      limit: 300,
    });
    res.json(tasks);
  })
);

async function readTaskBody(body, { partial }) {
  const data = {};
  if (!partial || body.title !== undefined) {
    data.title = cleanString(body.title, 200);
    if (!data.title) return { error: "Please describe the follow-up" };
  }
  if (!partial || body.dueAt !== undefined) {
    const due = new Date(body.dueAt);
    if (!body.dueAt || Number.isNaN(due.getTime())) return { error: "Please choose a due date" };
    data.dueAt = due;
  }
  if (body.contactId !== undefined) {
    if (body.contactId === null || body.contactId === "") data.contactId = null;
    else {
      const contact = await Contact.findByPk(body.contactId, { attributes: ["id"] });
      if (!contact) return { error: "Unknown contact" };
      data.contactId = contact.id;
    }
  }
  if (body.assignedToId !== undefined) {
    const staff = await Staff.findByPk(body.assignedToId);
    if (!staff || !staff.isActive) return { error: "Unknown staff member" };
    data.assignedToId = staff.id;
  }
  if (body.completed !== undefined) data.completedAt = body.completed ? new Date() : null;
  return { data };
}

tasksRouter.post(
  "/admin/tasks",
  asyncHandler(async (req, res) => {
    const { data, error } = await readTaskBody(req.body || {}, { partial: false });
    if (error) return res.status(400).json({ error });
    const task = await Task.create({ assignedToId: req.staff.id, ...data, createdById: req.staff.id });
    await task.reload({ include: INCLUDE });
    res.status(201).json(task);
  })
);

tasksRouter.patch(
  "/admin/tasks/:id",
  asyncHandler(async (req, res) => {
    const task = await Task.findByPk(req.params.id);
    if (!task) return res.status(404).json({ error: "Task not found" });
    const { data, error } = await readTaskBody(req.body || {}, { partial: true });
    if (error) return res.status(400).json({ error });
    Object.assign(task, data);
    await task.save();
    await task.reload({ include: INCLUDE });
    res.json(task);
  })
);

tasksRouter.delete(
  "/admin/tasks/:id",
  asyncHandler(async (req, res) => {
    const task = await Task.findByPk(req.params.id);
    if (!task) return res.status(404).json({ error: "Task not found" });
    await task.destroy();
    res.status(204).end();
  })
);
