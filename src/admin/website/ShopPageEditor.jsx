import { Link } from "react-router-dom";
import { useContentDoc } from "./useContentDoc.js";
import EditorBar from "./EditorBar.jsx";
import { TextField, SelectField, ImageField } from "./fields.jsx";
import { TONE_OPTIONS } from "./sectionTypes.js";

// The Handbags listing page: its banner and the short introduction above the products.
export default function ShopPageEditor() {
  const state = useContentDoc("page:handbags");
  const { draft, setDraft, reload } = state;
  if (!draft) return state.error ? <p className="admin-state">{state.error}</p> : <p className="admin-state">Loading…</p>;
  const set = (group, k) => (v) => setDraft({ ...draft, [group]: { ...draft[group], [k]: v } });

  return (
    <div className="web-editor">
      <EditorBar title="Shop page (Handbags)" hint="The banner and introduction above the product listing." viewUrl="/handbags" contentKey="page:handbags" state={state} onRestored={reload} />

      <section className="crm-card web-card">
        <h2>Google &amp; sharing</h2>
        <div className="admin-form__grid">
          <TextField label="Page title" value={draft.seo.title} onChange={set("seo", "title")} max={70} />
          <TextField label="Description" value={draft.seo.description} onChange={set("seo", "description")} max={170} multiline rows={2} />
        </div>
      </section>

      <section className="crm-card web-card">
        <h2>Banner</h2>
        <p className="crm-muted">
          Used when there are no slides for this page in <Link to="/admin/banners">Banners</Link>.
        </p>
        <div className="admin-form__grid">
          <SelectField label="Colour style" value={draft.hero.tone} onChange={set("hero", "tone")} options={TONE_OPTIONS} />
          <TextField label="Headline" value={draft.hero.title} onChange={set("hero", "title")} max={120} required />
          <TextField label="Text under the headline" value={draft.hero.subtitle} onChange={set("hero", "subtitle")} max={300} multiline rows={2} />
          <div className="admin-form__field--full">
            <ImageField value={draft.hero.image} onChange={set("hero", "image")} hint="Wide landscape photo." />
          </div>
        </div>
      </section>

      <section className="crm-card web-card">
        <h2>Introduction</h2>
        <p className="crm-muted">Shown above the products. The page title (e.g. “Totes”) is added automatically.</p>
        <div className="admin-form__grid">
          <TextField label="Text" value={draft.intro.body} onChange={set("intro", "body")} max={600} multiline rows={3} />
        </div>
      </section>
    </div>
  );
}
