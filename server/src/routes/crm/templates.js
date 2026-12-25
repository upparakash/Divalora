import { Router } from "express";
import { MessageTemplate } from "../../models/index.js";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { requireRole } from "../../middleware/requireAdminAuth.js";
import { cleanString } from "../../utils/phone.js";

export const templatesRouter = Router();

const ORDER = [["sortOrder", "ASC"], ["id", "ASC"]];

templatesRouter.get(
  "/admin/templates",
  asyncHandler(async (req, res) => {
    const where = req.query.all === "true" ? {} : { isActive: true };
    res.json(await MessageTemplate.findAll({ where, order: ORDER }));
  })
);

function readBody(body, partial) {
  const data = {};
  if (!partial || body.name !== undefined) {
    data.name = cleanString(body.name, 80);
    if (!data.name) return { error: "Give the template a short name" };
  }
  if (!partial || body.body !== undefined) {
    data.body = cleanString(body.body, 1000);
    if (!data.body) return { error: "Write the message" };
  }
  if (body.isActive !== undefined) data.isActive = !!body.isActive;
  if (body.sortOrder !== undefined && Number.isInteger(body.sortOrder)) data.sortOrder = body.sortOrder;
  return { data };
}

templatesRouter.post(
  "/admin/templates",
  requireRole("owner", "manager"),
  asyncHandler(async (req, res) => {
    const { data, error } = readBody(req.body || {}, false);
    if (error) return res.status(400).json({ error });
    const last = await MessageTemplate.max("sortOrder");
    res.status(201).json(await MessageTemplate.create({ sortOrder: (last ?? 0) + 1, ...data }));
  })
);

templatesRouter.put(
  "/admin/templates/:id",
  requireRole("owner", "manager"),
  asyncHandler(async (req, res) => {
    const template = await MessageTemplate.findByPk(req.params.id);
    if (!template) return res.status(404).json({ error: "Template not found" });
    const { data, error } = readBody(req.body || {}, true);
    if (error) return res.status(400).json({ error });
    await template.update(data);
    res.json(template);
  })
);

templatesRouter.delete(
  "/admin/templates/:id",
  requireRole("owner", "manager"),
  asyncHandler(async (req, res) => {
    const template = await MessageTemplate.findByPk(req.params.id);
    if (!template) return res.status(404).json({ error: "Template not found" });
    await template.destroy();
    res.status(204).end();
  })
);
