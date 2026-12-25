import { useEffect, useState } from "react";
import { getContentDoc, saveContentDoc } from "../../lib/adminApi.js";

// Content docs (cartOffer / popup / assistant) share this little loader.
export function useDoc(key) {
  const [value, setValue] = useState(null);
  const [state, setState] = useState({ busy: false, error: null, saved: false });
  useEffect(() => {
    getContentDoc(key)
      .then((d) => setValue(d.value ?? d))
      .catch((e) => setState((s) => ({ ...s, error: e.message })));
  }, [key]);
  async function save(next = value) {
    setState({ busy: true, error: null, saved: false });
    try {
      const d = await saveContentDoc(key, next);
      setValue(d.value ?? next);
      setState({ busy: false, error: null, saved: true });
      setTimeout(() => setState((s) => ({ ...s, saved: false })), 2500);
    } catch (e) {
      setState({ busy: false, error: e.message, saved: false });
    }
  }
  return { value, setValue, save, ...state };
}

