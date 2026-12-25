import { Router } from "express";
import { Content, ContentRevision, Media, Staff } from "../models/index.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { upload } from "../middleware/upload.js";
import { storage } from "../services/storage.js";
import { processImage, uniqueName, variantName } from "../services/images.js";
import { CONTENT_KEYS, getContent, saveContent, defaultContent } from "../services/content.js";
import { cleanString } from "../utils/phone.js";

// Protected by requireAdminAuth + owner/manager where mounted (see app.js).
export const adminContentRouter = Router();

export const CONTENT_WIDTHS = [800, 1600];

function checkKey(req, res) {
  if (!CONTENT_KEYS.includes(req.params.key)) {
    res.status(404).json({ error: "Unknown content" });
    return false;
  }
  return true;
}

adminContentRouter.get(
  "/admin/content/:key",
  asyncHandler(async (req, res) => {
    if (!checkKey(req, res)) return;
    const row = await Content.findByPk(req.params.key);
    const editor = row?.updatedById ? await Staff.findByPk(row.updatedById, { attributes: ["name"] }) : null;
    res.json({
      key: req.params.key,
      value: await getContent(req.params.key),
      isDefault: !row,
      updatedAt: row?.updatedAt || null,
      updatedBy: editor?.name || null,
    });
  })
);

adminContentRouter.put(
  "/admin/content/:key",
  asyncHandler(async (req, res) => {
    if (!checkKey(req, res)) return;
    const { value, error, unchanged } = await saveContent(req.params.key, req.body?.value, req.staff.id);
    if (error) return res.status(400).json({ error });
    res.json({ value, unchanged: !!unchanged, updatedAt: new Date(), updatedBy: req.staff.name });
  })
);

adminContentRouter.get(
  "/admin/content/:key/revisions",
  asyncHandler(async (req, res) => {
    if (!checkKey(req, res)) return;
    const rows = await ContentRevision.findAll({ where: { key: req.params.key }, order: [["id", "DESC"]], attributes: ["id", "staffId", "createdAt"] });
    const staff = await Staff.findAll({ attributes: ["id", "name"] });
    const names = Object.fromEntries(staff.map((s) => [s.id, s.name]));
    res.json(rows.map((r) => ({ id: r.id, replacedAt: r.createdAt, replacedBy: names[r.staffId] || null })));
  })
);

// Restore an earlier version (the current one is kept in history, so restore is itself undoable).
adminContentRouter.post(
  "/admin/content/:key/revisions/:id/restore",
  asyncHandler(async (req, res) => {
    if (!checkKey(req, res)) return;
    const rev = await ContentRevision.findOne({ where: { id: req.params.id, key: req.params.key } });
    if (!rev) return res.status(404).json({ error: "Version not found" });
    const { value, error } = await saveContent(req.params.key, rev.value, req.staff.id);
    if (error) return res.status(400).json({ error });
    res.json({ value });
  })
);

adminContentRouter.post(
  "/admin/content/:key/reset",
  asyncHandler(async (req, res) => {
    if (!checkKey(req, res)) return;
    const { value, error } = await saveContent(req.params.key, defaultContent(req.params.key), req.staff.id);
    if (error) return res.status(400).json({ error });
    res.json({ value });
  })
);

// ---- Image library -------------------------------------------------------------

adminContentRouter.get(
  "/admin/media",
  asyncHandler(async (_req, res) => {
    res.json(await Media.findAll({ order: [["id", "DESC"]], limit: 500 }));
  })
);

adminContentRouter.post(
  "/admin/media",
  upload.single("image"),
  asyncHandler(async (req, res) => {
    if (!req.file) return res.status(400).json({ error: "Choose an image to upload" });
    let processed;
    try {
      processed = await processImage(req.file.buffer, { base: uniqueName("img-"), widths: CONTENT_WIDTHS });
    } catch {
      return res.status(400).json({ error: "That file couldn't be read as an image" });
    }
    for (const out of processed.outputs) await storage.put(`content/${out.name}`, out.buffer, out.contentType);
    const media = await Media.create({
      filename: processed.filename,
      alt: cleanString(req.body?.alt, 200),
      width: processed.width,
      height: processed.height,
      uploadedById: req.staff.id,
    });
    res.status(201).json(media);
  })
);

adminContentRouter.put(
  "/admin/media/:id",
  asyncHandler(async (req, res) => {
    const media = await Media.findByPk(req.params.id);
    if (!media) return res.status(404).json({ error: "Image not found" });
    media.alt = cleanString(req.body?.alt, 200);
    await media.save();
    res.json(media);
  })
);

adminContentRouter.delete(
  "/admin/media/:id",
  asyncHandler(async (req, res) => {
    const media = await Media.findByPk(req.params.id);
    if (!media) return res.status(404).json({ error: "Image not found" });
    // Refuse to delete an image a page still shows.
    const used = await Content.findAll();
    const src = `content/${media.filename}`;
    const where = used.filter((c) => JSON.stringify(c.value).includes(`"${src}"`)).map((c) => c.key.replace("page:", ""));
    if (where.length) return res.status(409).json({ error: `This image is used on: ${where.join(", ")}. Replace it there first.` });
    await media.destroy();
    await storage.remove(src);
    for (const w of CONTENT_WIDTHS) await storage.remove(`content/${variantName(media.filename, w)}`);
    res.status(204).end();
  })
);

adminContentRouter.use((err, _req, res, next) => {
  if (err.name === "MulterError" || err.message?.includes("JPEG, PNG, or WEBP")) return res.status(400).json({ error: err.message });
  next(err);
});
