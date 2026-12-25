import { Router } from "express";
import rateLimit from "express-rate-limit";
import { cleanString } from "../utils/phone.js";

// Browsers report JavaScript errors here so problems customers hit show up
// in the server logs (where the host's log viewer / alerts can see them).
export const clientErrorsRouter = Router();

const limiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 20, standardHeaders: "draft-8", legacyHeaders: false });

clientErrorsRouter.post("/client-errors", limiter, (req, res) => {
  const b = req.body || {};
  const message = cleanString(b.message, 500);
  if (message) {
    console.error(
      `[client-error] ${message} | page=${cleanString(b.page, 200) || "?"} | source=${cleanString(b.source, 200) || "?"} | ua=${cleanString(req.get("user-agent"), 160) || "?"}`,
      b.stack ? `\n${cleanString(b.stack, 2000)}` : ""
    );
  }
  res.status(204).end();
});
