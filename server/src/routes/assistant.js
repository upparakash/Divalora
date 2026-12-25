import { Router } from "express";
import rateLimit from "express-rate-limit";
import { Op } from "sequelize";
import Anthropic from "@anthropic-ai/sdk";
import { ChatMessage } from "../models/index.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { cleanString } from "../utils/phone.js";
import { loadCustomer, requireCustomer } from "../middleware/customerAuth.js";
import { assistantConfigured, streamReply } from "../services/assistant.js";
import { getContent } from "../services/content.js";
import { guidedReply } from "../services/concierge.js";
import { logCustomerActivity } from "../services/customers.js";

export const assistantRouter = Router();
assistantRouter.use("/assistant", loadCustomer);

// Each reply costs money: keep bursts and daily use per customer in check.
const burstLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  limit: 30,
  keyGenerator: (req) => `c${req.customer?.id}`,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { error: "You're sending messages very quickly — please wait a few minutes." },
});
const DAILY_LIMIT = 120;
const HISTORY_TURNS = 20; // messages sent to the model
const SHOWN = 60; // messages shown when the panel opens

const FALLBACK = "I'm sorry, I can't help with that here. A Client Advisor will be happy to assist you.\n[[handoff]]";

assistantRouter.get(
  "/assistant/history",
  requireCustomer,
  asyncHandler(async (req, res) => {
    const rows = await ChatMessage.findAll({ where: { customerId: req.customer.id }, order: [["id", "DESC"]], limit: SHOWN });
    const cfg = await getContent("assistant");
    res.json({ available: cfg?.enabled !== false, mode: assistantConfigured() ? "ai" : "guided", messages: rows.reverse().map((m) => ({ id: m.id, role: m.role, content: m.content, at: m.createdAt })) });
  })
);

assistantRouter.delete(
  "/assistant/history",
  requireCustomer,
  asyncHandler(async (req, res) => {
    await ChatMessage.destroy({ where: { customerId: req.customer.id } });
    res.status(204).end();
  })
);

// Server-sent events: {type:"text",text} pieces, then {type:"done"} or {type:"error"}.
assistantRouter.post(
  "/assistant/chat",
  requireCustomer,
  burstLimiter,
  asyncHandler(async (req, res) => {
    const cfg = await getContent("assistant");
    if (cfg?.enabled === false) return res.status(503).json({ error: "The assistant is offline right now", offline: true });
    const message = cleanString(req.body?.message, 1500);
    if (!message) return res.status(400).json({ error: "Type a message" });
    const raw = req.body?.context && typeof req.body.context === "object" ? req.body.context : {};
    const context = {
      path: cleanString(raw.path, 200) || null,
      product: /^[a-z0-9-]{1,160}$/.test(String(raw.product || "")) ? raw.product : null,
      colour: cleanString(raw.colour, 60) || null,
    };

    const c = req.customer;
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
    if ((await ChatMessage.count({ where: { customerId: c.id, role: "user", createdAt: { [Op.gte]: since } } })) >= DAILY_LIMIT) {
      return res.status(429).json({ error: "You've reached today's chat limit — a Client Advisor can help you further.", handoff: true });
    }

    const isFirst = (await ChatMessage.count({ where: { customerId: c.id } })) === 0;
    await ChatMessage.create({ customerId: c.id, role: "user", content: message });
    const recent = (await ChatMessage.findAll({ where: { customerId: c.id }, order: [["id", "DESC"]], limit: HISTORY_TURNS })).reverse();
    // The model needs alternating turns that start with the customer.
    const history = [];
    for (const m of recent) {
      if (!history.length && m.role !== "user") continue;
      const last = history[history.length - 1];
      if (last && last.role === m.role) last.content += `\n\n${m.content}`;
      else history.push({ role: m.role, content: m.content });
    }

    res.status(200);
    res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
    // no-transform keeps the compression middleware from buffering the stream.
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("X-Accel-Buffering", "no");
    res.flushHeaders?.();
    const send = (obj) => res.write(`data: ${JSON.stringify(obj)}\n\n`);

    const controller = new AbortController();
    res.on("close", () => controller.abort());

    const finish = async (reply) => {
      await ChatMessage.create({ customerId: c.id, role: "assistant", content: reply });
      send({ type: "done" });
      if (isFirst) logCustomerActivity(c, `Chatted with the shopping assistant: "${message.slice(0, 140)}"`).catch(() => {});
    };
    // Without AI credentials, the guided concierge answers from the catalogue and store settings.
    // Off a product page, "this bag" means the one bag Lora last described.
    const lastReply = recent.filter((m) => m.role === "assistant").pop();
    const lastBags = lastReply ? [...lastReply.content.matchAll(/\[\[product:([a-z0-9-]+)/g)].map((x) => x[1]) : [];
    const guidedContext = context.product || new Set(lastBags).size !== 1 ? context : { ...context, product: lastBags[0] };
    const guided = () => guidedReply({ customer: c, message, market: req.market, context: guidedContext });

    try {
      if (!assistantConfigured()) {
        const reply = await guided();
        send({ type: "text", text: reply });
        return await finish(reply);
      }
      const { text, refused } = await streamReply({ customer: c, history, market: req.market, context, onText: (t) => send({ type: "text", text: t }), signal: controller.signal });
      const reply = refused || !text.trim() ? FALLBACK : text.trim();
      if (refused || !text.trim()) send({ type: "replace", text: reply });
      await finish(reply);
    } catch (err) {
      if (controller.signal.aborted) return;
      console.error("[assistant]", err instanceof Anthropic.APIError ? `${err.status} ${err.message}` : err.message);
      // The AI failed: answer with the guided concierge rather than an error.
      try {
        const reply = await guided();
        send({ type: "replace", text: reply });
        await finish(reply);
      } catch (inner) {
        console.error("[assistant] guided fallback", inner.message);
        send({ type: "error", error: "Sorry, something went wrong. Please try again or speak to a Client Advisor.", handoff: true });
      }
    } finally {
      res.end();
    }
  })
);
