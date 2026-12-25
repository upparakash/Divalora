import { useCallback, useState } from "react";
import { ordersApi } from "../lib/accountApi.js";
import { formatPrice } from "../lib/format.js";
import { decimalsOf } from "../lib/currencies.js";

function loadRazorpay() {
  if (window.Razorpay) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "https://checkout.razorpay.com/v1/checkout.js";
    s.async = true;
    s.onload = resolve;
    s.onerror = () => reject(new Error("Couldn't load the payment window — check your connection and try again"));
    document.head.appendChild(s);
  });
}

// Opens the payment window for an order and confirms the result with the
// server. Resolves "paid" or "dismissed"; rejects on errors.
// In development without Razorpay keys, a clearly-labelled test window is
// shown instead (the server refuses it in production).
export function usePayment() {
  const [testPayment, setTestPayment] = useState(null); // { number, amount, resolve, reject }

  const pay = useCallback(async (number, payment) => {
    if (payment.provider === "fake") {
      const currency = payment.currency || "INR";
      return new Promise((resolve, reject) => setTestPayment({ number, amount: payment.amount / 10 ** decimalsOf(currency), currency, resolve, reject }));
    }
    await loadRazorpay();
    return new Promise((resolve, reject) => {
      const rz = new window.Razorpay({
        key: payment.key,
        order_id: payment.gatewayOrderId,
        amount: payment.amount,
        // Amount is in the currency's smallest unit (cents, paise; yen have none).
        currency: payment.currency || "INR",
        name: "DIVELORA",
        description: `Order ${number}`,
        prefill: payment.prefill,
        theme: { color: "#000000" },
        handler: async (resp) => {
          try {
            await ordersApi.verify({ orderNumber: number, ...resp });
            resolve("paid");
          } catch (err) {
            reject(err);
          }
        },
        modal: { ondismiss: () => resolve("dismissed") },
      });
      rz.on("payment.failed", () => {
        // Razorpay shows the failure and lets the customer retry inside the window.
      });
      rz.open();
    });
  }, []);

  async function finishTest(outcome) {
    const t = testPayment;
    setTestPayment(null);
    if (outcome === "dismiss") return t.resolve("dismissed");
    try {
      const proof = await ordersApi.fakePay(t.number, outcome);
      if (proof.failed) return t.resolve("dismissed");
      await ordersApi.verify({ orderNumber: t.number, ...proof });
      t.resolve("paid");
    } catch (err) {
      t.reject(err);
    }
  }

  const modal = testPayment ? (
    <div className="test-pay" role="dialog" aria-modal="true" aria-labelledby="test-pay-title">
      <div className="test-pay__panel">
        <span className="test-pay__badge">Development only</span>
        <h2 id="test-pay-title">Test payment</h2>
        <p>
          Razorpay isn't connected yet, so this pretend payment stands in for it. Order {testPayment.number} ·{" "}
          {formatPrice(testPayment.amount, testPayment.currency)} ({testPayment.currency})
        </p>
        <div className="test-pay__actions">
          <button className="btn-gold" onClick={() => finishTest("success")}>
            Pay successfully
          </button>
          <button className="btn-outline" onClick={() => finishTest("fail")}>
            Simulate failure
          </button>
          <button className="shop-link" onClick={() => finishTest("dismiss")}>
            Close without paying
          </button>
        </div>
      </div>
    </div>
  ) : null;

  return { pay, modal };
}
