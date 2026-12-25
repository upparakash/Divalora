import { useContentDoc } from "./useContentDoc.js";
import EditorBar from "./EditorBar.jsx";
import { TextField, LinkField } from "./fields.jsx";

export default function AnnouncementEditor() {
  const state = useContentDoc("announcement");
  const { draft, setDraft, reload } = state;
  if (!draft) return state.error ? <p className="admin-state">{state.error}</p> : <p className="admin-state">Loading…</p>;
  const set = (k) => (v) => setDraft({ ...draft, [k]: v });

  return (
    <div className="web-editor">
      <EditorBar title="Announcement bar" hint="A thin message strip above the header on every page." viewUrl="/" contentKey="announcement" state={state} onRestored={reload} />
      <section className="crm-card web-card">
        <label className="crm-switch">
          <input type="checkbox" checked={draft.enabled} onChange={(e) => set("enabled")(e.target.checked)} />
          <span>
            <strong>Show the announcement bar</strong>
            <small>Visitors can close it; it reappears for them when you change the message.</small>
          </span>
        </label>
        <div className="admin-form__grid">
          <div className="admin-form__field--full">
            <TextField label="Message" value={draft.text} onChange={set("text")} max={140} placeholder="e.g. Complimentary delivery across India" hint="Keep it short — it shows on one line." />
          </div>
          <LinkField label="Link (optional)" value={draft.link} onChange={set("link")} />
          <TextField label="Link text" value={draft.linkLabel} onChange={set("linkLabel")} max={30} placeholder="e.g. Shop now" />
        </div>
        {draft.text && (
          <div className="web-announce-preview" aria-label="Preview">
            {draft.text} {draft.link && <u>{draft.linkLabel || "Learn more"}</u>}
          </div>
        )}
      </section>
    </div>
  );
}
