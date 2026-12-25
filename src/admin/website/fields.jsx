import { useEffect, useId, useState } from "react";
import { listMedia, uploadMedia } from "../../lib/adminApi.js";
import { contentImage } from "../../lib/contentImage.js";
import { CATEGORIES } from "../../lib/categories.js";

// Small building blocks for the website editors.

export function TextField({ label, value, onChange, max, hint, required, multiline, rows = 3, placeholder }) {
  const id = useId();
  const count = (value || "").length;
  return (
    <div className="admin-form__field">
      <label htmlFor={id}>
        {label}
        {required && " *"}
      </label>
      {multiline ? (
        <textarea id={id} rows={rows} value={value || ""} maxLength={max} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
      ) : (
        <input id={id} value={value || ""} maxLength={max} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
      )}
      <span className="admin-form__hint web-field__hint">
        <span>{hint}</span>
        {max && count > max * 0.8 && (
          <span className={count >= max ? "web-field__count is-full" : "web-field__count"}>
            {count}/{max}
          </span>
        )}
      </span>
    </div>
  );
}

export function SelectField({ label, value, onChange, options, hint }) {
  const id = useId();
  return (
    <div className="admin-form__field">
      <label htmlFor={id}>{label}</label>
      <select id={id} value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      {hint && <span className="admin-form__hint">{hint}</span>}
    </div>
  );
}

const LINK_SUGGESTIONS = [
  { value: "/handbags", label: "All handbags" },
  { value: "/handbags?new=true", label: "New arrivals" },
  ...CATEGORIES.map((c) => ({ value: `/handbags/${c.slug}`, label: c.plural })),
  { value: "/about", label: "About / Our story" },
  { value: "/contact", label: "Contact us" },
  { value: "/faq", label: "FAQ" },
  { value: "/policies/shipping", label: "Shipping & delivery" },
  { value: "/policies/returns", label: "Returns & exchanges" },
  { value: "/policies/care", label: "Care guide" },
];

export function LinkField({ label = "Link", value, onChange, hint = "A page on this site (start with /) or a full https:// address." }) {
  const id = useId();
  return (
    <div className="admin-form__field">
      <label htmlFor={id}>{label}</label>
      <input id={id} list={`${id}-list`} value={value || ""} placeholder="/handbags" onChange={(e) => onChange(e.target.value)} />
      <datalist id={`${id}-list`}>
        {LINK_SUGGESTIONS.map((l) => (
          <option key={l.value} value={l.value}>
            {l.label}
          </option>
        ))}
      </datalist>
      <span className="admin-form__hint">{hint}</span>
    </div>
  );
}


// Photos that ship with the website.
const SITE_IMAGES = ["hero-zebra", "hero-green", "galleria", "atelier-interior", "mint-tote", "totes", "shoulder-bags", "top-handle"].map(
  (n) => `/editorial/${n}.webp`
);

export function ImageField({ label = "Image", value, onChange, hint }) {
  const [open, setOpen] = useState(false);
  const preview = contentImage(value);
  return (
    <div className="admin-form__field">
      <label>{label}</label>
      <div className="web-image">
        <div className="web-image__thumb">{preview.src ? <img src={preview.src} alt="" /> : <span>No image</span>}</div>
        <div className="web-image__side">
          <button type="button" className="admin-btn admin-btn--ghost admin-btn--sm" onClick={() => setOpen(true)}>
            {preview.src ? "Change image" : "Choose image"}
          </button>
          {preview.src && (
            <button type="button" className="admin-link-btn" onClick={() => onChange({ src: "", alt: "" })}>
              Remove
            </button>
          )}
          <input
            className="web-image__alt"
            value={value?.alt || ""}
            maxLength={200}
            placeholder="Describe the image (for screen readers & Google)"
            onChange={(e) => onChange({ ...value, alt: e.target.value })}
            disabled={!preview.src}
            aria-label="Image description"
          />
        </div>
      </div>
      {hint && <span className="admin-form__hint">{hint}</span>}
      {open && (
        <ImagePicker
          onClose={() => setOpen(false)}
          onPick={(src, alt) => {
            onChange({ src, alt: alt || value?.alt || "" });
            setOpen(false);
          }}
        />
      )}
    </div>
  );
}

export function ImagePicker({ onClose, onPick }) {
  const [media, setMedia] = useState(null);
  const [error, setError] = useState(null);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    listMedia()
      .then(setMedia)
      .catch((err) => setError(err.message));
    const onKey = (e) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  async function upload(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setUploading(true);
    setError(null);
    try {
      const m = await uploadMedia(file);
      onPick(`content/${m.filename}`, m.alt);
    } catch (err) {
      setError(err.message);
      setUploading(false);
    }
  }

  return (
    <div className="crm-modal" role="presentation" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="crm-modal__panel admin-form web-picker" role="dialog" aria-modal="true" aria-labelledby="pick-title">
        <div className="crm-modal__head">
          <h2 id="pick-title">Choose an image</h2>
          <button type="button" className="crm-modal__close" onClick={onClose} aria-label="Close">
            ×
          </button>
        </div>
        <label className="admin-btn web-picker__upload">
          {uploading ? "Uploading…" : "Upload a new image"}
          <input type="file" accept="image/jpeg,image/png,image/webp" onChange={upload} disabled={uploading} hidden />
        </label>
        <p className="admin-form__hint">JPEG, PNG or WEBP up to 8 MB. Large photos are resized and optimised automatically. Landscape images work best for banners.</p>
        {error && <div className="admin-form__error">{error}</div>}

        <h3>Image library</h3>
        {!media ? (
          <p className="admin-state">Loading…</p>
        ) : media.length === 0 ? (
          <p className="crm-empty">No uploads yet.</p>
        ) : (
          <div className="web-picker__grid">
            {media.map((m) => (
              <button type="button" key={m.id} className="web-picker__item" onClick={() => onPick(`content/${m.filename}`, m.alt)} title={m.alt || m.filename}>
                <img src={contentImage({ src: `content/${m.filename}` }).src} alt="" loading="lazy" />
              </button>
            ))}
          </div>
        )}

        <h3>Website photos</h3>
        <div className="web-picker__grid">
          {SITE_IMAGES.map((src) => (
            <button type="button" key={src} className="web-picker__item" onClick={() => onPick(src)} title={src}>
              <img src={src} alt="" loading="lazy" />
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
