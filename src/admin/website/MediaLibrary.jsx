import { useEffect, useState } from "react";
import { listMedia, uploadMedia, updateMedia, deleteMedia } from "../../lib/adminApi.js";
import { contentImage } from "../../lib/contentImage.js";
import { formatDate } from "../crm/shared.js";

export default function MediaLibrary() {
  const [items, setItems] = useState(null);
  const [error, setError] = useState(null);
  const [uploading, setUploading] = useState(0);

  const load = () => listMedia().then(setItems);
  useEffect(() => {
    load().catch((err) => setError(err.message));
  }, []);

  async function upload(e) {
    const files = [...(e.target.files || [])];
    e.target.value = "";
    setError(null);
    setUploading(files.length);
    for (const f of files) {
      try {
        await uploadMedia(f);
      } catch (err) {
        setError(`${f.name}: ${err.message}`);
      }
      setUploading((n) => n - 1);
    }
    await load();
  }

  async function saveAlt(m, alt) {
    if ((m.alt || "") === alt) return;
    await updateMedia(m.id, alt).catch((err) => setError(err.message));
    await load();
  }

  async function remove(m) {
    if (!window.confirm("Delete this image?")) return;
    try {
      await deleteMedia(m.id);
      await load();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div className="web-editor">
      <div className="web-bar">
        <div className="web-bar__title">
          <h1>Image library</h1>
          <p className="crm-muted">Photos for page sections. Uploads are resized and optimised automatically.</p>
        </div>
        <label className="admin-btn">
          {uploading ? `Uploading ${uploading}…` : "+ Upload images"}
          <input type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={upload} disabled={!!uploading} hidden />
        </label>
      </div>
      {error && <div className="admin-form__error">{error}</div>}
      {!items ? (
        <p className="admin-state">Loading…</p>
      ) : items.length === 0 ? (
        <div className="crm-card crm-empty-state">
          <p>No images yet. Upload photos here, or straight from any image field in the page editor.</p>
        </div>
      ) : (
        <div className="web-media">
          {items.map((m) => (
            <figure key={m.id} className="web-media__item">
              <img src={contentImage({ src: `content/${m.filename}` }).src} alt={m.alt || ""} loading="lazy" />
              <figcaption>
                <input defaultValue={m.alt || ""} placeholder="Describe this image" maxLength={200} onBlur={(e) => saveAlt(m, e.target.value)} aria-label="Image description" />
                <span className="crm-muted">
                  {m.width}×{m.height} · {formatDate(m.createdAt)}
                </span>
                <button type="button" className="admin-link-btn" onClick={() => remove(m)}>
                  Delete
                </button>
              </figcaption>
            </figure>
          ))}
        </div>
      )}
    </div>
  );
}
