import rateLimit from "express-rate-limit";

const common = {
  standardHeaders: "draft-8",
  legacyHeaders: false,
};

// Public forms (newsletter, contact, enquiry): generous for real visitors,
// tight enough to stop a script from flooding the leads table.
export const publicFormLimiter = rateLimit({
  ...common,
  windowMs: 15 * 60 * 1000,
  limit: 10,
  message: { error: "Too many submissions — please try again in a few minutes." },
});

// Admin login: slows down password guessing. Successful logins don't count.
export const loginLimiter = rateLimit({
  ...common,
  windowMs: 15 * 60 * 1000,
  limit: 10,
  skipSuccessfulRequests: true,
  message: { error: "Too many login attempts — please wait 15 minutes and try again." },
});
