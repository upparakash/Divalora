import nodemailer from "nodemailer";
import { env } from "../config/env.js";

let transport = null;

export function mailConfigured() {
  return Boolean(env.mail.host);
}

function getTransport() {
  if (!transport) {
    transport = nodemailer.createTransport({
      host: env.mail.host,
      port: env.mail.port,
      secure: env.mail.secure,
      auth: env.mail.user ? { user: env.mail.user, pass: env.mail.pass } : undefined,
    });
  }
  return transport;
}

// Sends an email, or just logs it when SMTP isn't configured (local dev).
// Never throws — a failed notification must not break the request that
// triggered it. Returns { sent, error }.
export async function sendMail({ to, subject, text, html }) {
  if (!to) return { sent: false, error: "No recipient" };
  if (!mailConfigured()) {
    console.log(`[mail disabled] To: ${to} | ${subject}`);
    return { sent: false, error: "Email sending isn't set up yet (SMTP_HOST is empty)" };
  }
  try {
    await getTransport().sendMail({ from: env.mail.from, to, subject, text, html });
    return { sent: true };
  } catch (err) {
    console.error(`[mail] failed to send "${subject}" to ${to}:`, err.message);
    return { sent: false, error: err.message };
  }
}

const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

// Minimal, email-client-safe layout. `rows` is a list of { title, lines[], href }.
export function renderEmail({ heading, intro, rows = [], ctaLabel, ctaHref, footer }) {
  const items = rows
    .map(
      (r) => `<tr><td style="padding:12px 0;border-bottom:1px solid #eee">
        <a href="${esc(r.href)}" style="color:#111;font-weight:600;text-decoration:none">${esc(r.title)}</a>
        ${(r.lines || []).map((l) => `<div style="color:#555;font-size:13px;margin-top:2px">${esc(l)}</div>`).join("")}
      </td></tr>`
    )
    .join("");
  const html = `<!doctype html><html><body style="margin:0;background:#f4f5f7;font-family:Arial,Helvetica,sans-serif;color:#111">
  <table width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px">
  <table width="100%" style="max-width:560px;background:#fff;border-radius:8px" cellpadding="0" cellspacing="0">
  <tr><td style="padding:20px 24px;background:#15171a;border-radius:8px 8px 0 0;color:#fff;letter-spacing:3px;font-family:Georgia,serif">DIVELORA</td></tr>
  <tr><td style="padding:24px">
    <h1 style="font-size:19px;margin:0 0 8px">${esc(heading)}</h1>
    ${intro ? `<p style="color:#444;font-size:14px;margin:0 0 12px">${esc(intro)}</p>` : ""}
    ${items ? `<table width="100%" cellpadding="0" cellspacing="0">${items}</table>` : ""}
    ${ctaHref ? `<p style="margin:20px 0 0"><a href="${esc(ctaHref)}" style="display:inline-block;background:#111;color:#fff;padding:10px 18px;border-radius:6px;text-decoration:none;font-size:14px">${esc(ctaLabel)}</a></p>` : ""}
  </td></tr>
  <tr><td style="padding:14px 24px;color:#888;font-size:12px;border-top:1px solid #eee">${esc(footer || "You're receiving this because you're on the DIVELORA team. Change notification settings under My Account in the admin.")}</td></tr>
  </table></td></tr></table></body></html>`;
  const text = [heading, intro, ...rows.map((r) => [r.title, ...(r.lines || []), r.href].join("\n")), ctaHref && `${ctaLabel}: ${ctaHref}`]
    .filter(Boolean)
    .join("\n\n");
  return { html, text };
}
