import { Router } from "express";
import { Lead } from "../models/Lead.js";
import { Product } from "../models/Product.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { publicFormLimiter } from "../middleware/rateLimits.js";
import { normalizePhone, cleanString, EMAIL_RE } from "../utils/phone.js";
import { recordWebsiteSubmission } from "../services/crm.js";
import { notifyNewLead } from "../services/notifications.js";

export const leadsRouter = Router();

leadsRouter.post(
  "/leads",
  publicFormLimiter,
  asyncHandler(async (req, res) => {
    const body = req.body || {};

    // Honeypot: real visitors never see or fill this field. Pretend success
    // so bots don't learn they were caught.
    if (body.website) return res.status(201).json({ ok: true });

    const type = body.type;
    // Order requests come only from the bag (POST /api/order-requests).
    if (!["newsletter", "contact", "enquiry"].includes(type)) {
      return res.status(400).json({ error: "Unknown form type" });
    }

    const name = cleanString(body.name, 120);
    const email = cleanString(body.email, 160)?.toLowerCase() || null;
    const phone = normalizePhone(body.phone);
    const message = cleanString(body.message, 2000);
    const pagePath = cleanString(body.pagePath, 255);

    if (email && !EMAIL_RE.test(email)) {
      return res.status(400).json({ error: "Please enter a valid email address" });
    }
    if (phone === undefined) {
      return res.status(400).json({ error: "Please enter a valid phone number" });
    }

    if (type === "newsletter") {
      if (!email) return res.status(400).json({ error: "Please enter your email address" });
      // Signing up twice is harmless — don't create duplicates or reveal
      // whether an address is already on the list.
      const existing = await Lead.findOne({ where: { type: "newsletter", email } });
      if (!existing) await recordWebsiteSubmission({ type, email, pagePath });
      return res.status(201).json({ ok: true });
    }

    if (!name) return res.status(400).json({ error: "Please enter your name" });
    if (!email && !phone) {
      return res.status(400).json({ error: "Please give a phone number or email so we can reply" });
    }
    if (type === "contact" && !message) {
      return res.status(400).json({ error: "Please enter a message" });
    }

    const payload = { type, name, email, phone, message, pagePath };

    if (type === "enquiry") {
      const product = body.productSlug
        ? await Product.findOne({ where: { slug: String(body.productSlug) }, attributes: ["id", "name", "slug"] })
        : null;
      if (!product) return res.status(400).json({ error: "Unknown product" });
      Object.assign(payload, { productId: product.id, productName: product.name, productSlug: product.slug });
    }

    const { contact, lead } = await recordWebsiteSubmission(payload);
    res.status(201).json({ ok: true });
    // After responding: the customer shouldn't wait on email delivery.
    notifyNewLead(contact, lead).catch((err) => console.error("[notify]", err.message));
  })
);
