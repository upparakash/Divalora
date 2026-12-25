import { Router } from "express";
import { Banner, PLACEMENTS, TONES } from "../models/Banner.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { upload, uploadBanner, extForBannerMimeType, isVideoMimeType } from "../middleware/upload.js";
import { storage } from "../services/storage.js";
import { processImage, uniqueName, variantName, BANNER_WIDTHS } from "../services/images.js";

async function removeBannerFile(banner, filename, withVariants) {
  if (!filename) return;
  await storage.remove(`banners/${banner.id}/${filename}`);
  if (withVariants) for (const w of BANNER_WIDTHS) await storage.remove(`banners/${banner.id}/${variantName(filename, w)}`);
}

// Protected by requireAdminAuth where this router is mounted (see app.js).
export const adminBannersRouter = Router();

const REQUIRED_FIELDS = ["placement", "title"];
const EDITABLE_FIELDS = [
  "placement",
  "eyebrow",
  "title",
  "subtitle",
  "ctaLabel",
  "ctaTo",
  "tone",
  "isActive",
];

function validateBannerBody(body, { partial = false } = {}) {
  if (!partial) {
    const missing = REQUIRED_FIELDS.filter((f) => !body[f]);
    if (missing.length) return `Missing required field(s): ${missing.join(", ")}`;
  }
  if (body.placement !== undefined && !PLACEMENTS.includes(body.placement)) {
    return `Unknown placement: ${body.placement}`;
  }
  if (body.tone !== undefined && !TONES.includes(body.tone)) {
    return `Unknown tone: ${body.tone}`;
  }
  return null;
}

adminBannersRouter.get(
  "/admin/banners",
  asyncHandler(async (_req, res) => {
    const banners = await Banner.findAll({
      order: [
        ["placement", "ASC"],
        ["sortOrder", "ASC"],
        ["id", "ASC"],
      ],
    });
    res.json(banners);
  })
);

adminBannersRouter.get(
  "/admin/banners/:id",
  asyncHandler(async (req, res) => {
    const banner = await Banner.findByPk(req.params.id);
    if (!banner) return res.status(404).json({ error: "Banner not found" });
    res.json(banner);
  })
);

adminBannersRouter.post(
  "/admin/banners",
  asyncHandler(async (req, res) => {
    const error = validateBannerBody(req.body);
    if (error) return res.status(400).json({ error });

    const payload = Object.fromEntries(
      EDITABLE_FIELDS.map((f) => [f, req.body[f]]).filter(([, v]) => v !== undefined)
    );
    const banner = await Banner.create(payload);
    res.status(201).json(banner);
  })
);

adminBannersRouter.put(
  "/admin/banners/:id",
  asyncHandler(async (req, res) => {
    const banner = await Banner.findByPk(req.params.id);
    if (!banner) return res.status(404).json({ error: "Banner not found" });

    const error = validateBannerBody(req.body, { partial: true });
    if (error) return res.status(400).json({ error });

    for (const field of EDITABLE_FIELDS) {
      if (req.body[field] !== undefined) banner[field] = req.body[field];
    }
    await banner.save();
    res.json(banner);
  })
);

adminBannersRouter.patch(
  "/admin/banners/:id/flags",
  asyncHandler(async (req, res) => {
    const banner = await Banner.findByPk(req.params.id);
    if (!banner) return res.status(404).json({ error: "Banner not found" });

    if (req.body.isActive !== undefined) banner.isActive = !!req.body.isActive;
    await banner.save();
    res.json(banner);
  })
);

adminBannersRouter.patch(
  "/admin/banners/reorder",
  asyncHandler(async (req, res) => {
    const { order } = req.body; // [{ id, sortOrder }, ...]
    if (!Array.isArray(order)) {
      return res.status(400).json({ error: "Body must be { order: [{ id, sortOrder }] }" });
    }

    await Promise.all(order.map(({ id, sortOrder }) => Banner.update({ sortOrder }, { where: { id } })));

    const banners = await Banner.findAll({
      order: [
        ["placement", "ASC"],
        ["sortOrder", "ASC"],
        ["id", "ASC"],
      ],
    });
    res.json(banners);
  })
);

adminBannersRouter.delete(
  "/admin/banners/:id",
  asyncHandler(async (req, res) => {
    const banner = await Banner.findByPk(req.params.id);
    if (!banner) return res.status(404).json({ error: "Banner not found" });

    await banner.destroy();
    await storage.removePrefix(`banners/${req.params.id}`);

    res.status(204).end();
  })
);

adminBannersRouter.post(
  "/admin/banners/:id/media",
  uploadBanner.single("media"),
  asyncHandler(async (req, res) => {
    const banner = await Banner.findByPk(req.params.id);
    if (!banner) return res.status(404).json({ error: "Banner not found" });
    if (!req.file) return res.status(400).json({ error: "No media file provided" });

    const isVideo = isVideoMimeType(req.file.mimetype);
    const previous = { media: banner.mediaFilename, variants: banner.mediaVariants, poster: banner.posterFilename };

    if (isVideo) {
      const filename = `${uniqueName("media-")}.${extForBannerMimeType(req.file.mimetype)}`;
      await storage.put(`banners/${banner.id}/${filename}`, req.file.buffer, req.file.mimetype);
      banner.mediaFilename = filename;
      banner.mediaVariants = false;
    } else {
      let processed;
      try {
        processed = await processImage(req.file.buffer, { base: uniqueName("media-"), widths: BANNER_WIDTHS });
      } catch {
        return res.status(400).json({ error: "That file couldn't be read as an image" });
      }
      for (const out of processed.outputs) {
        await storage.put(`banners/${banner.id}/${out.name}`, out.buffer, out.contentType);
      }
      banner.mediaFilename = processed.filename;
      banner.mediaVariants = true;
      // A poster only belongs to a video.
      banner.posterFilename = null;
    }
    banner.mediaType = isVideo ? "video" : "image";
    await banner.save();

    await removeBannerFile(banner, previous.media, previous.variants);
    if (!isVideo) await removeBannerFile(banner, previous.poster, false);

    res.status(201).json(banner);
  })
);

adminBannersRouter.delete(
  "/admin/banners/:id/media",
  asyncHandler(async (req, res) => {
    const banner = await Banner.findByPk(req.params.id);
    if (!banner) return res.status(404).json({ error: "Banner not found" });

    await removeBannerFile(banner, banner.mediaFilename, banner.mediaVariants);
    await removeBannerFile(banner, banner.posterFilename, false);

    banner.mediaFilename = null;
    banner.posterFilename = null;
    banner.mediaVariants = false;
    await banner.save();

    res.json(banner);
  })
);

// Poster is an optional still frame shown while a video banner loads (and
// as its fallback image) — reuses the plain image-only `upload` middleware
// since a poster is always a photo, never itself a video.
adminBannersRouter.post(
  "/admin/banners/:id/poster",
  upload.single("poster"),
  asyncHandler(async (req, res) => {
    const banner = await Banner.findByPk(req.params.id);
    if (!banner) return res.status(404).json({ error: "Banner not found" });
    if (!req.file) return res.status(400).json({ error: "No poster file provided" });

    let processed;
    try {
      processed = await processImage(req.file.buffer, { base: uniqueName("poster-"), widths: [] });
    } catch {
      return res.status(400).json({ error: "That file couldn't be read as an image" });
    }
    const [jpeg] = processed.outputs;
    await storage.put(`banners/${banner.id}/${jpeg.name}`, jpeg.buffer, jpeg.contentType);

    const previous = banner.posterFilename;
    banner.posterFilename = jpeg.name;
    await banner.save();
    if (previous) await removeBannerFile(banner, previous, false);

    res.status(201).json(banner);
  })
);

adminBannersRouter.use((err, _req, res, next) => {
  if (err.name === "MulterError" || err.message?.includes("MP4/WEBM") || err.message?.includes("JPEG, PNG, or WEBP")) {
    return res.status(400).json({ error: err.message });
  }
  next(err);
});
