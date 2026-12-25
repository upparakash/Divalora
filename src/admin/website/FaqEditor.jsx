import { useContentDoc } from "./useContentDoc.js";
import EditorBar from "./EditorBar.jsx";
import { TextField } from "./fields.jsx";
import { ListEditor } from "./SectionForm.jsx";

export default function FaqEditor() {
  const state = useContentDoc("faq");
  const { draft, setDraft, reload } = state;
  if (!draft) return state.error ? <p className="admin-state">{state.error}</p> : <p className="admin-state">Loading…</p>;

  return (
    <div className="web-editor">
      <EditorBar title="FAQ" hint="Questions on the Frequently Asked Questions page." viewUrl="/faq" contentKey="faq" state={state} onRestored={reload} />
      <section className="crm-card web-card">
        <ListEditor
          items={draft.items}
          onChange={(items) => setDraft({ ...draft, items })}
          max={60}
          itemLabel="Question"
          make={() => ({ q: "New question?", a: "" })}
          render={(it, update) => (
            <>
              <TextField label="Question" value={it.q} onChange={(v) => update({ ...it, q: v })} max={200} required />
              <TextField label="Answer" value={it.a} onChange={(v) => update({ ...it, a: v })} max={2000} multiline rows={3} required hint="Leave a blank line between paragraphs." />
            </>
          )}
        />
      </section>
    </div>
  );
}
