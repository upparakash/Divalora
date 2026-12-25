import { useCallback, useEffect, useState } from "react";
import { getContentDoc, saveContentDoc } from "../../lib/adminApi.js";

// Loads one content document for editing; tracks unsaved changes and saves.
export function useContentDoc(key) {
  const [doc, setDoc] = useState(null); // { value, isDefault, updatedAt, updatedBy }
  const [draft, setDraft] = useState(null);
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);
  const [savedAt, setSavedAt] = useState(null);

  const load = useCallback(async () => {
    const d = await getContentDoc(key);
    setDoc(d);
    setDraft(structuredClone(d.value));
  }, [key]);

  useEffect(() => {
    load().catch((err) => setError(err.message));
  }, [load]);

  const dirty = doc && draft && JSON.stringify(doc.value) !== JSON.stringify(draft);

  // Warn before leaving the page with unsaved edits.
  useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (e) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [dirty]);

  const save = useCallback(async () => {
    setSaving(true);
    setError(null);
    try {
      const r = await saveContentDoc(key, draft);
      setDoc({ value: r.value, isDefault: false, updatedAt: r.updatedAt, updatedBy: r.updatedBy });
      setDraft(structuredClone(r.value));
      setSavedAt(new Date());
      return true;
    } catch (err) {
      setError(err.message);
      return false;
    } finally {
      setSaving(false);
    }
  }, [key, draft]);

  const discard = useCallback(() => {
    setDraft(structuredClone(doc.value));
    setError(null);
  }, [doc]);

  return { doc, draft, setDraft, dirty, save, saving, error, setError, savedAt, reload: load, discard };
}
