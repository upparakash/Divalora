import { env } from "../config/env.js";

// Phone login is available when MSG91 is configured, or always in local
// development (where the code is printed to the server log instead).
export function smsAvailable() {
  return Boolean(env.auth.msg91AuthKey && env.auth.msg91TemplateId) || env.isDev;
}

export async function sendOtpSms(phone, code) {
  if (!env.auth.msg91AuthKey || !env.auth.msg91TemplateId) {
    if (env.isDev) {
      console.log(`[sms disabled] Login code for ${phone}: ${code}`);
      return { sent: true };
    }
    return { sent: false, error: "Phone login isn't available right now" };
  }
  try {
    const res = await fetch("https://control.msg91.com/api/v5/flow", {
      method: "POST",
      headers: { authkey: env.auth.msg91AuthKey, "Content-Type": "application/json", accept: "application/json" },
      body: JSON.stringify({
        template_id: env.auth.msg91TemplateId,
        short_url: "0",
        recipients: [{ mobiles: phone.replace(/\D/g, ""), OTP: code, otp: code }],
      }),
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) throw new Error(`MSG91 responded ${res.status}`);
    return { sent: true };
  } catch (err) {
    console.error("[sms] failed:", err.message);
    return { sent: false, error: "We couldn't send the code. Please try again." };
  }
}
