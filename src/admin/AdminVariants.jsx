import { useEffect, useState } from "react";
import { listVariants, createVariant, updateVariant, deleteVariant } from "../lib/adminApi.js";
import { productImageUrl } from "../lib/api.js";

const EMPTY = { sku: "", colorway: "", size: "", stock: "", priceOverride: "", images: [] };

function toForm(v) {
  return {
    sku: v.sku,
    colorway: v.colorway || "",
    size: v.size || "",
    stock: v.stock === null ? "" : String(v.stock),
    priceOverride: v.priceOverride === null ? "" : String(Number(v.priceOverride)),
    images: v.images || [],
  };
}

// Options (colour / size) for one product, each with its own SKU and stock.
// Empty stock = not tracked (always shown as available).
export default function AdminVariants({ product }) {
  const [items, setItems] = useState(null);
  const [editing, setEditing] = useState(null); // null | "new" | variant
  const [form, setForm] = useState(EMPTY);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [busy, setBusy] = useState(false);

  async function load() {
    setItems(await listVariants(product.id));
  }

  useEffect(() => {
    load().catch((err) => setError(err.message));
  }, [product.id]); // eslint-disable-line react-hooks/exhaustive-deps

  function open(v) {
    setError(null);
    setNotice(null);
    setEditing(v || "new");
    setForm(v ? toForm(v) : { ...EMPTY, sku: `${product.styleCode}-${(items?.length || 0) + 1}` });
  }

  async function save(e) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const payload = { ...form, stock: form.stock === "" ? null : Number(form.stock), priceOverride: form.priceOverride === "" ? null : form.priceOverride };
      const saved = editing === "new" ? await createVariant(product.id, payload) : await updateVariant(editing.id, payload);
      if (saved.notified && (saved.notified.emailed || saved.notified.followUps)) {
        setNotice(
          `Back in stock: ${saved.notified.emailed} customer(s) emailed${saved.notified.followUps ? `, ${saved.notified.followUps} follow-up(s) added for phone requests` : ""}.`
        );
      }
      setEditing(null);
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function quickStock(v, stock) {
    setError(null);
    setNotice(null);
    try {
      const saved = await updateVariant(v.id, { stock });
      if (saved.notified && (saved.notified.emailed || saved.notified.followUps)) {
        setNotice(`Back in stock: ${saved.notified.emailed} emailed, ${saved.notified.followUps} follow-up(s) added.`);
      }
      await load();
    } catch (err) {
      setError(err.message);
    }
  }

  async function remove(v) {
    if (!window.confirm(`Delete the option ${v.sku}? Customers with it in their bag will see it removed.`)) return;
    await deleteVariant(v.id).catch((err) => setError(err.message));
    await load();
  }

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const toggleImage = (f) => setForm((s) => ({ ...s, images: s.images.includes(f) ? s.images.filter((x) => x !== f) : [...s.images, f] }));

  return (
    <div className="admin-images admin-variants">
      <h2>Options &amp; stock</h2>
      <p className="admin-form__hint">
        Each colour / size the customer can choose, with its own SKU and stock. Leave stock empty if you don't track it. At 3 or fewer the site shows "Only N left"; at 0
        it shows "Sold out" and offers "Notify me".
      </p>
      {notice && <p className="crm-success">{notice}</p>}
      {error && <div className="admin-form__error">{error}</div>}

      {!items ? (
        <p className="admin-state">Loading…</p>
      ) : (
        <div className="admin-table-scroll">
          <table className="admin-table admin-variants__table">
            <thead>
              <tr>
                <th>SKU</th>
                <th>Colour</th>
                <th>Size</th>
                <th>Stock</th>
                <th>Price</th>
                <th>Waiting</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {items.length === 0 && (
                <tr>
                  <td colSpan={7} className="crm-muted">
                    No options — customers can only enquire about this product. Add one to make it buyable.
                  </td>
                </tr>
              )}
              {items.map((v) => (
                <tr key={v.id} className={v.isActive ? "" : "crm-row--inactive"}>
                  <td>{v.sku}</td>
                  <td>{v.colorway || "—"}</td>
                  <td>{v.size || "—"}</td>
                  <td>
                    <div className="admin-variants__stock">
                      <button type="button" className="admin-btn admin-btn--ghost admin-btn--sm" disabled={!v.stock} onClick={() => quickStock(v, Math.max(0, (v.stock || 0) - 1))} aria-label="One less">
                        −
                      </button>
                      <span className={v.stock === 0 ? "admin-variants__out" : ""}>{v.stock === null ? "Not tracked" : v.stock === 0 ? "Sold out" : v.stock}</span>
                      <button type="button" className="admin-btn admin-btn--ghost admin-btn--sm" onClick={() => quickStock(v, (v.stock || 0) + 1)} aria-label="One more">
                        +
                      </button>
                    </div>
                  </td>
                  <td>{v.priceOverride === null ? <span className="crm-muted">Product price</span> : `${product.currency} ${Number(v.priceOverride).toLocaleString("en-IN")}`}</td>
                  <td>{v.waiting ? <span className="crm-quiet">{v.waiting} waiting</span> : <span className="crm-muted">—</span>}</td>
                  <td>
                    <div className="admin-table__actions">
                      <button type="button" className="admin-btn admin-btn--ghost admin-btn--sm" onClick={() => open(v)}>
                        Edit
                      </button>
                      <button type="button" className="admin-btn admin-btn--ghost admin-btn--sm" onClick={() => updateVariant(v.id, { isActive: !v.isActive }).then(load)}>
                        {v.isActive ? "Hide" : "Show"}
                      </button>
                      <button type="button" className="admin-btn admin-btn--danger admin-btn--sm" onClick={() => remove(v)}>
                        Delete
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {editing ? (
        <form className="admin-form admin-variants__form" onSubmit={save}>
          <h3>{editing === "new" ? "New option" : `Edit ${editing.sku}`}</h3>
          <div className="admin-form__grid">
            <div className="admin-form__field">
              <label htmlFor="vf-sku">SKU *</label>
              <input id="vf-sku" required value={form.sku} onChange={set("sku")} />
            </div>
            <div className="admin-form__field">
              <label htmlFor="vf-colour">Colour</label>
              <input id="vf-colour" value={form.colorway} onChange={set("colorway")} placeholder="e.g. Nero" />
            </div>
            <div className="admin-form__field">
              <label htmlFor="vf-size">Size</label>
              <input id="vf-size" value={form.size} onChange={set("size")} placeholder="e.g. Medium" />
            </div>
            <div className="admin-form__field">
              <label htmlFor="vf-stock">Stock</label>
              <input id="vf-stock" type="number" min={0} value={form.stock} onChange={set("stock")} placeholder="Empty = not tracked" />
            </div>
            <div className="admin-form__field">
              <label htmlFor="vf-price">Price for this option ({product.currency})</label>
              <input id="vf-price" type="number" min={0} step="0.01" value={form.priceOverride} onChange={set("priceOverride")} placeholder="Empty = product price" />
            </div>
          </div>
          {product.images?.length > 0 && (
            <div className="admin-form__field">
              <label>Photos of this option</label>
              <div className="admin-variants__images">
                {product.images.map((f, i) => (
                  <button
                    type="button"
                    key={f}
                    className={"admin-variants__img" + (form.images.includes(f) ? " is-on" : "")}
                    onClick={() => toggleImage(f)}
                    aria-pressed={form.images.includes(f)}
                  >
                    <img src={productImageUrl(product, i)} alt="" />
                  </button>
                ))}
              </div>
              <span className="admin-form__hint">Choose the photos that show this colour. None selected = all photos.</span>
            </div>
          )}
          <div className="admin-form__actions">
            <button className="admin-btn" type="submit" disabled={busy}>
              {busy ? "Saving…" : "Save option"}
            </button>
            <button className="admin-btn admin-btn--ghost" type="button" onClick={() => setEditing(null)}>
              Cancel
            </button>
          </div>
        </form>
      ) : (
        <button className="admin-btn admin-btn--ghost" type="button" onClick={() => open(null)}>
          + Add option
        </button>
      )}
    </div>
  );
}
