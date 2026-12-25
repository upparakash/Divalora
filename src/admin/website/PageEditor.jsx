import { useState } from "react";
import { Link } from "react-router-dom";
import { useContentDoc } from "./useContentDoc.js";
import EditorBar from "./EditorBar.jsx";
import SectionForm from "./SectionForm.jsx";
import { TextField } from "./fields.jsx";
import { SECTION_TYPES, SECTION_LABEL, sectionSummary } from "./sectionTypes.js";

const PAGES = {
  home: { key: "page:home", title: "Home page", url: "/", placement: "home" },
  about: { key: "page:about", title: "About page", url: "/about", placement: "about" },
};

const newId = () => Math.random().toString(36).slice(2, 10);

// Build a page from sections: edit, reorder, hide, duplicate, add, delete.
export default function PageEditor({ page }) {
  const cfg = PAGES[page];
  const state = useContentDoc(cfg.key);
  const { draft, setDraft, reload } = state;
  const [openId, setOpenId] = useState(null);
  const [adding, setAdding] = useState(false);

  if (!draft) return state.error ? <p className="admin-state">{state.error}</p> : <p className="admin-state">Loading…</p>;

  const sections = draft.sections;
  const setSections = (next) => setDraft({ ...draft, sections: next });
  const update = (i, s) => setSections(sections.map((x, j) => (j === i ? s : x)));
  const move = (i, d) => {
    const next = [...sections];
    [next[i], next[i + d]] = [next[i + d], next[i]];
    setSections(next);
  };

  function add(type) {
    const t = SECTION_TYPES.find((x) => x.type === type);
    const s = { id: newId(), type, visible: true, ...t.make() };
    setSections([...sections, s]);
    setOpenId(s.id);
    setAdding(false);
  }

  return (
    <div className="web-editor">
      <EditorBar
        title={cfg.title}
        hint="Changes go live when you press Save & publish."
        viewUrl={cfg.url}
        contentKey={cfg.key}
        state={state}
        onRestored={reload}
      />

      <section className="crm-card web-card">
        <h2>Google &amp; sharing</h2>
        <p className="crm-muted">How this page appears in Google results and when the link is shared on WhatsApp.</p>
        <div className="admin-form__grid">
          <TextField label="Page title" value={draft.seo.title} onChange={(v) => setDraft({ ...draft, seo: { ...draft.seo, title: v } })} max={70} hint="“| DIVELORA” is added automatically." />
          <TextField
            label="Description"
            value={draft.seo.description}
            onChange={(v) => setDraft({ ...draft, seo: { ...draft.seo, description: v } })}
            max={170}
            multiline
            rows={2}
            hint="One or two sentences."
          />
        </div>
      </section>

      <div className="web-sections__head">
        <h2>Sections</h2>
        <span className="crm-muted">Shown top to bottom. The first hero uses this page's slides from <Link to="/admin/banners">Banners</Link> when there are any.</span>
      </div>

      <ol className="web-sections">
        {sections.map((s, i) => {
          const open = openId === s.id;
          return (
            <li key={s.id} className={"web-section" + (s.visible ? "" : " is-hidden") + (open ? " is-open" : "")}>
              <div className="web-section__head">
                <button type="button" className="web-section__toggle" onClick={() => setOpenId(open ? null : s.id)} aria-expanded={open}>
                  <span className="web-section__type">{SECTION_LABEL[s.type]}</span>
                  <span className="web-section__summary">{sectionSummary(s)}</span>
                  {!s.visible && <span className="crm-tag">Hidden</span>}
                </button>
                <div className="web-list__tools">
                  <button type="button" className="admin-btn admin-btn--ghost admin-btn--sm" disabled={i === 0} onClick={() => move(i, -1)} aria-label="Move up">
                    ↑
                  </button>
                  <button type="button" className="admin-btn admin-btn--ghost admin-btn--sm" disabled={i === sections.length - 1} onClick={() => move(i, 1)} aria-label="Move down">
                    ↓
                  </button>
                  <button type="button" className="admin-btn admin-btn--ghost admin-btn--sm" onClick={() => update(i, { ...s, visible: !s.visible })}>
                    {s.visible ? "Hide" : "Show"}
                  </button>
                  <button
                    type="button"
                    className="admin-btn admin-btn--ghost admin-btn--sm"
                    onClick={() => {
                      const copy = { ...structuredClone(s), id: newId() };
                      setSections([...sections.slice(0, i + 1), copy, ...sections.slice(i + 1)]);
                    }}
                  >
                    Duplicate
                  </button>
                  <button
                    type="button"
                    className="admin-btn admin-btn--danger admin-btn--sm"
                    onClick={() => window.confirm(`Delete this ${SECTION_LABEL[s.type].toLowerCase()} section?`) && setSections(sections.filter((_, j) => j !== i))}
                  >
                    Delete
                  </button>
                </div>
              </div>
              {open && (
                <div className="web-section__body">
                  <SectionForm section={s} onChange={(v) => update(i, v)} />
                </div>
              )}
            </li>
          );
        })}
      </ol>

      {adding ? (
        <div className="crm-card web-add">
          <div className="crm-card__head">
            <h2>Add a section</h2>
            <button type="button" className="admin-link-btn" onClick={() => setAdding(false)}>
              Cancel
            </button>
          </div>
          <div className="web-add__grid">
            {SECTION_TYPES.map((t) => (
              <button key={t.type} type="button" className="web-add__type" onClick={() => add(t.type)}>
                <strong>{t.label}</strong>
                <span>{t.help}</span>
              </button>
            ))}
          </div>
        </div>
      ) : (
        <button type="button" className="admin-btn admin-btn--ghost" onClick={() => setAdding(true)}>
          + Add a section
        </button>
      )}
    </div>
  );
}
