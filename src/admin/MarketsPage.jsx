import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { getMarkets, saveMarketCurrencies, saveShippingZones, liveRates } from "../lib/adminApi.js";
import { COUNTRIES, countryName } from "../lib/countries.js";
import { priceFromInr, amountFromInr } from "../lib/currencies.js";
import { formatPrice } from "../lib/format.js";

// Admin → Settings → Markets & shipping: the currencies the shop sells in
// (exchange rate, markup, rounding) and the international shipping zones.
// Base prices stay in INR; the website converts them for each shopper.
export default function MarketsPage() {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    getMarkets().then(setData).catch((err) => setError(err.message));
  }, []);

  if (!data) return <p className="admin-state">{error || "Loading…"}</p>;

  return (
    <div className="crm-settings">
      <div className="admin__toolbar">
        <div>
          <h1>Markets &amp; shipping</h1>
          <p className="crm-muted">
            Prices are set in INR. Shoppers abroad see them converted to their currency with the rate, markup and rounding below — or the exact price you enter on a
            product (Products → a product → “Prices in other currencies”). India orders are always charged in INR with GST; exports carry 0% GST.
          </p>
        </div>
      </div>
      <CurrenciesCard data={data} onSaved={setData} />
      <ZonesCard data={data} onSaved={setData} />
    </div>
  );
}

function CurrenciesCard({ data, onSaved }) {
  const initial = useMemo(() => Object.fromEntries(data.currencies.map((c) => [c.code, { enabled: c.enabled, rate: String(c.rate), markup: String(c.markup ?? 0), rounding: String(c.rounding) }])), [data]);
  const [form, setForm] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(null);
  const [fields, setFields] = useState({});
  const [suggested, setSuggested] = useState(null);
  const dirty = JSON.stringify(form) !== JSON.stringify(initial);

  const set = (code, k, v) => setForm((f) => ({ ...f, [code]: { ...f[code], [k]: v } }));

  async function save() {
    setBusy(true);
    setMessage(null);
    setFields({});
    try {
      const payload = Object.fromEntries(Object.entries(form).map(([code, c]) => [code, { enabled: c.enabled, rate: Number(c.rate), markup: Number(c.markup || 0), rounding: c.rounding }]));
      const next = await saveMarketCurrencies(payload);
      onSaved(next);
      setMessage({ kind: "ok", text: "Saved. The website uses the new prices within a minute." });
    } catch (err) {
      setFields(err.fields || {});
      setMessage({ kind: "error", text: err.message });
    } finally {
      setBusy(false);
    }
  }

  async function fetchRates() {
    setMessage(null);
    try {
      const { rates } = await liveRates();
      setSuggested(rates);
    } catch (err) {
      setMessage({ kind: "error", text: err.message });
    }
  }

  function applySuggested() {
    setForm((f) => Object.fromEntries(Object.entries(f).map(([code, c]) => [code, suggested?.[code] ? { ...c, rate: String(suggested[code]) } : c])));
    setSuggested(null);
  }

  const sample = 50000; // ₹50,000 example bag
  return (
    <section className="admin-form crm-settings__group">
      <h2>Currencies</h2>
      <p className="crm-muted crm-settings__note">
        Rate = rupees for 1 unit of the currency. Markup is added on top (e.g. 10 for duties-inclusive pricing feel or card fees). Rounding gives clean prices. Bag-offer
        thresholds, coupon amounts and shipping rates are converted with the rate and markup, then tidied (nearest 50 / 10 / 1).
        {data.ratesUpdatedAt && ` Last saved ${new Date(data.ratesUpdatedAt).toLocaleString("en-IN")}.`}
      </p>
      {message && <p className={message.kind === "ok" ? "crm-success" : "admin-form__error"}>{message.text}</p>}
      <div className="admin-table-scroll">
        <table className="admin-table">
          <thead>
            <tr>
              <th>Currency</th>
              <th>On</th>
              <th>₹ per 1 unit</th>
              <th>Markup %</th>
              <th>Rounding</th>
              <th>₹50,000 bag shows as</th>
            </tr>
          </thead>
          <tbody>
            {data.currencies.map((c) => {
              const f = form[c.code];
              const isInr = c.code === "INR";
              const m = { code: c.code, rate: Number(f.rate) || c.defaultRate, markup: Number(f.markup) || 0, rounding: f.rounding, decimals: c.decimals };
              return (
                <tr key={c.code}>
                  <td>
                    <strong>
                      {c.symbol.trim()} {c.code}
                    </strong>{" "}
                    <span className="crm-muted">{c.name}</span>
                    {fields[c.code] && <div className="admin-form__error">{fields[c.code]}</div>}
                  </td>
                  <td>
                    <input type="checkbox" aria-label={`Sell in ${c.code}`} disabled={isInr} checked={f.enabled} onChange={(e) => set(c.code, "enabled", e.target.checked)} />
                  </td>
                  <td>
                    {isInr ? (
                      "1 (base)"
                    ) : (
                      <>
                        <input type="number" min="0" step="any" style={{ width: "7rem" }} aria-label={`${c.code} rate`} value={f.rate} onChange={(e) => set(c.code, "rate", e.target.value)} />
                        {suggested?.[c.code] && <div className="crm-muted">today ≈ {suggested[c.code]}</div>}
                      </>
                    )}
                  </td>
                  <td>{isInr ? "—" : <input type="number" step="any" style={{ width: "5rem" }} aria-label={`${c.code} markup`} value={f.markup} onChange={(e) => set(c.code, "markup", e.target.value)} />}</td>
                  <td>
                    {isInr ? (
                      "Exact"
                    ) : (
                      <select aria-label={`${c.code} rounding`} value={f.rounding} onChange={(e) => set(c.code, "rounding", e.target.value)}>
                        {Object.entries(data.roundingRules).map(([k, label]) => (
                          <option key={k} value={k}>
                            {label}
                          </option>
                        ))}
                      </select>
                    )}
                  </td>
                  <td>{formatPrice(isInr ? sample : priceFromInr(sample, m), c.code)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="admin-form__actions" style={{ display: "flex", gap: "0.75rem", flexWrap: "wrap", marginTop: "1rem" }}>
        <button type="button" className="admin-btn" disabled={busy || !dirty} onClick={save}>
          {busy ? "Saving…" : dirty ? "Save currencies" : "Saved"}
        </button>
        <button type="button" className="admin-btn admin-btn--ghost" onClick={fetchRates}>
          Look up today's rates
        </button>
        {suggested && (
          <button type="button" className="admin-btn admin-btn--ghost" onClick={applySuggested}>
            Use today's rates (then Save)
          </button>
        )}
      </div>
      <p className="crm-muted crm-settings__note">
        Charging in currencies other than INR needs <strong>International payments</strong> switched on in your Razorpay Dashboard (Account &amp; Settings → International
        payments). Today's rates come from a public exchange-rate service; nothing about your customers is sent.
      </p>
    </section>
  );
}

const blankZone = () => ({ id: `zone-${Date.now().toString(36)}`, name: "", countries: [], rate: "", freeAbove: "", estimate: "", enabled: true });

function ZonesCard({ data, onSaved }) {
  const toForm = (zones) => zones.map((z) => ({ ...z, rate: z.rate ?? "", freeAbove: z.freeAbove ?? "", estimate: z.estimate || "" }));
  const [zones, setZones] = useState(() => toForm(data.zones));
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(null);
  const usd = data.currencies.find((c) => c.code === "USD");
  const settings = data.settings || {};

  const update = (i, patch) => setZones((zs) => zs.map((z, j) => (j === i ? { ...z, ...patch } : z)));

  async function save() {
    setBusy(true);
    setMessage(null);
    try {
      const next = await saveShippingZones(zones.map((z) => ({ ...z, rate: z.rate === "" ? null : Number(z.rate), freeAbove: z.freeAbove === "" ? null : Number(z.freeAbove) })));
      onSaved(next);
      setZones(toForm(next.zones));
      setMessage({ kind: "ok", text: "Shipping zones saved." });
    } catch (err) {
      setMessage({ kind: "error", text: err.message });
    } finally {
      setBusy(false);
    }
  }

  const usdHint = (inr) => (usd && inr !== "" && Number(inr) > 0 ? ` ≈ ${formatPrice(amountFromInr(Number(inr), { ...usd, decimals: 2 }), "USD")}` : "");

  return (
    <section className="admin-form crm-settings__group">
      <h2>Shipping zones</h2>
      <p className="crm-muted crm-settings__note">
        Countries outside every enabled zone can still browse, but checkout says “we don't ship to … yet”. Rates and free-shipping levels are in ₹ and converted for the
        shopper. India uses Shiprocket and the fee in <Link to="/admin/settings">Store settings</Link>; international orders are shipped manually (courier, AWB and
        tracking link on the order page), duties unpaid.
      </p>
      {message && <p className={message.kind === "ok" ? "crm-success" : "admin-form__error"}>{message.text}</p>}
      {zones.map((z, i) =>
        z.id === "india" ? (
          <div key={z.id} className="markets-zone">
            <strong>India</strong>
            <span className="crm-muted">
              {" "}
              — fee {settings.shippingFee != null ? `₹${settings.shippingFee}` : "not set"}, free above {settings.freeShippingAbove != null ? `₹${settings.freeShippingAbove}` : "—"} (Store settings). INR, GST,
              Cash on Delivery and Shiprocket.
            </span>
          </div>
        ) : (
          <div key={z.id} className="markets-zone">
            <div className="admin-form__grid">
              <div className="admin-form__field">
                <label htmlFor={`z-name-${i}`}>Zone name</label>
                <input id={`z-name-${i}`} value={z.name} onChange={(e) => update(i, { name: e.target.value })} />
              </div>
              <div className="admin-form__field">
                <label htmlFor={`z-on-${i}`}>Shipping to this zone</label>
                <label className="crm-switch">
                  <input id={`z-on-${i}`} type="checkbox" checked={z.enabled} onChange={(e) => update(i, { enabled: e.target.checked })} />
                  <span>
                    <strong>{z.enabled ? "On" : "Off"}</strong>
                  </span>
                </label>
              </div>
              <div className="admin-form__field">
                <label htmlFor={`z-rate-${i}`}>Flat rate (₹){usdHint(z.rate)}</label>
                <input id={`z-rate-${i}`} type="number" min="0" step="any" value={z.rate} onChange={(e) => update(i, { rate: e.target.value })} />
              </div>
              <div className="admin-form__field">
                <label htmlFor={`z-free-${i}`}>Free above (₹, optional){usdHint(z.freeAbove)}</label>
                <input id={`z-free-${i}`} type="number" min="0" step="any" value={z.freeAbove} onChange={(e) => update(i, { freeAbove: e.target.value })} />
              </div>
              <div className="admin-form__field admin-form__field--full">
                <label htmlFor={`z-eta-${i}`}>Delivery estimate (shown at checkout)</label>
                <input id={`z-eta-${i}`} value={z.estimate} placeholder="7–10 business days" onChange={(e) => update(i, { estimate: e.target.value })} />
              </div>
              <div className="admin-form__field admin-form__field--full">
                <label htmlFor={`z-add-${i}`}>Countries</label>
                <div className="markets-chips">
                  {z.countries.map((c) => (
                    <span key={c} className="markets-chip">
                      {c === "*" ? "All other countries" : countryName(c)}
                      <button type="button" aria-label={`Remove ${countryName(c)}`} onClick={() => update(i, { countries: z.countries.filter((x) => x !== c) })}>
                        ×
                      </button>
                    </span>
                  ))}
                </div>
                <select
                  id={`z-add-${i}`}
                  value=""
                  onChange={(e) => e.target.value && update(i, { countries: [...new Set([...z.countries, e.target.value])] })}
                >
                  <option value="">Add a country…</option>
                  <option value="*">All other countries (rest of world)</option>
                  {COUNTRIES.filter((c) => c.code !== "IN" && !z.countries.includes(c.code)).map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <button type="button" className="admin-btn admin-btn--ghost admin-btn--sm" onClick={() => setZones((zs) => zs.filter((_, j) => j !== i))}>
              Remove zone
            </button>
          </div>
        )
      )}
      <div style={{ display: "flex", gap: "0.75rem", flexWrap: "wrap", marginTop: "1rem" }}>
        <button type="button" className="admin-btn" disabled={busy} onClick={save}>
          {busy ? "Saving…" : "Save zones"}
        </button>
        <button type="button" className="admin-btn admin-btn--ghost" onClick={() => setZones((zs) => [...zs, blankZone()])}>
          + Add a zone
        </button>
      </div>
    </section>
  );
}
