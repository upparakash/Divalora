import { Link } from "react-router-dom";
import { TextField, SelectField, LinkField, ImageField } from "../website/fields.jsx";
import { useDoc } from "./useDoc.js";
import "./engagement.css";

// Admin → Website → Pop-up & assistant: the welcome pop-up after sign-in and
// "Lora", the AI shopping assistant.
export default function ExperiencePage() {
  return (
    <>
      <div className="admin__toolbar">
        <div>
          <div className="crm-contact__crumbs">
            <Link to="/admin/website">← Website</Link>
          </div>
          <h1>Pop-up &amp; assistant</h1>
        </div>
      </div>
      <PopupEditor />
      <AssistantEditor />
    </>
  );
}

function Saver({ doc, label }) {
  return (
    <>
      {doc.error && <div className="admin-form__error">{doc.error}</div>}
      <div className="admin-form__actions">
        <button className="admin-btn" onClick={() => doc.save()} disabled={doc.busy}>
          {doc.busy ? "Saving…" : doc.saved ? "Saved ✓" : label}
        </button>
      </div>
    </>
  );
}

function PopupEditor() {
  const doc = useDoc("popup");
  const v = doc.value;
  if (!v) return <section className="admin-form eng-section">{doc.error ? <div className="admin-form__error">{doc.error}</div> : <p className="admin-state">Loading…</p>}</section>;
  const set = (k) => (val) => doc.setValue({ ...v, [k]: val });
  return (
    <section className="admin-form eng-section">
      <div className="eng-section__head">
        <div>
          <h2>Welcome pop-up</h2>
          <p className="crm-muted">Opens a few seconds after a signed-in visit starts (not on the bag, checkout or policy pages).</p>
        </div>
        <label className="eng-check">
          <input type="checkbox" checked={!!v.enabled} onChange={(e) => set("enabled")(e.target.checked)} /> On
        </label>
      </div>
      <div className="admin-form__grid">
        <SelectField
          label="Shows"
          value={v.mode}
          onChange={set("mode")}
          options={[
            { value: "scratch", label: "Scratch card (when a campaign is running)" },
            { value: "newsletter", label: "Newsletter sign-up" },
          ]}
          hint={<>Scratch cards are set up in <Link to="/admin/offers">Offers</Link>.</>}
        />
        <TextField label="Title" value={v.title} onChange={set("title")} max={90} required />
        <TextField label="Text" value={v.body} onChange={set("body")} max={300} multiline />
        <TextField label="Button text" value={v.ctaLabel} onChange={set("ctaLabel")} max={40} />
        <LinkField label="Button link" value={v.ctaLink} onChange={set("ctaLink")} />
        <div className="admin-form__field">
          <label htmlFor="pp-delay">Delay (seconds)</label>
          <input id="pp-delay" type="number" min="0" max="60" value={v.delaySeconds} onChange={(e) => set("delaySeconds")(Number(e.target.value))} />
        </div>
        <div className="admin-form__field">
          <label htmlFor="pp-again">Show again after (days)</label>
          <input id="pp-again" type="number" min="0" max="365" value={v.showAgainDays} onChange={(e) => set("showAgainDays")(Number(e.target.value))} />
          <span className="admin-form__hint">Remembered only if the shopper allows functional cookies</span>
        </div>
      </div>
      <ImageField label="Image" value={v.image} onChange={set("image")} />
      <Saver doc={doc} label="Save pop-up" />
    </section>
  );
}

function AssistantEditor() {
  const doc = useDoc("assistant");
  const v = doc.value;
  if (!v) return <section className="admin-form eng-section">{doc.error ? <div className="admin-form__error">{doc.error}</div> : <p className="admin-state">Loading…</p>}</section>;
  const set = (k) => (val) => doc.setValue({ ...v, [k]: val });
  return (
    <section className="admin-form eng-section">
      <div className="eng-section__head">
        <div>
          <h2>Shopping assistant</h2>
          <p className="crm-muted">An AI style advisor in the bottom-right corner. It knows your bags, prices, policies and the shopper's own orders, and hands over to WhatsApp when a person is needed. Every chat is saved on the customer's CRM contact.</p>
        </div>
        <label className="eng-check">
          <input type="checkbox" checked={!!v.enabled} onChange={(e) => set("enabled")(e.target.checked)} /> On
        </label>
      </div>
      <div className="admin-form__grid">
        <TextField label="Name" value={v.name} onChange={set("name")} max={30} />
        <TextField label="Greeting" value={v.greeting} onChange={set("greeting")} max={300} multiline />
      </div>
      <TextField
        label="Suggested questions (one per line)"
        value={(v.suggestions || []).join("\n")}
        onChange={(t) => set("suggestions")(t.split("\n").slice(0, 6))}
        multiline
        rows={4}
        hint="Up to 6 — shown as tap-to-ask buttons"
      />
      <Saver doc={doc} label="Save assistant" />
    </section>
  );
}
