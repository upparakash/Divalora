import { useEffect, useState } from "react";
import { TextField, SelectField, LinkField, ImageField } from "./fields.jsx";
import { listProducts } from "../../lib/adminApi.js";
import { TONE_OPTIONS } from "./sectionTypes.js";

// The fields for one page section, by type.
export default function SectionForm({ section, onChange }) {
  const set = (k) => (v) => onChange({ ...section, [k]: v });

  switch (section.type) {
    case "hero":
      return (
        <div className="admin-form__grid">
          <SelectField
            label="Colour style"
            value={section.tone}
            onChange={set("tone")}
            options={TONE_OPTIONS}
            hint="Used behind the text when there's no image."
          />
          <SelectField
            label="Which products"
            value={section.source}
            onChange={set("source")}
            options={[
              { value: "featured", label: "Marked “Featured” in Products" },
              { value: "new", label: "Marked “New” in Products" },
              { value: "newest", label: "Most recently added" },
            ]}
            hint="Products with photos are shown first."
          />
          <SelectField
            label="Layout"
            value={section.layout === "grid" ? "grid" : "slider"}
            onChange={set("layout")}
            options={[
              {
                value: "slider",
                label: "Slider — a row that scrolls sideways",
              },
              { value: "grid", label: "Grid — rows of products" },
            ]}
          />
          {section.layout === "grid" ? (
            <SelectField
              label="How many"
              value={String(section.limit)}
              onChange={(v) => onChange({ ...section, limit: Number(v) })}
              options={[2, 3, 4, 6, 8, 12].map((n) => ({
                value: String(n),
                label: String(n),
              }))}
            />
          ) : (
            <SelectField
              label="Category tabs"
              value={section.tabs === false ? "off" : "on"}
              onChange={(v) => onChange({ ...section, tabs: v === "on" })}
              options={[
                { value: "on", label: "Show tabs above the slider" },
                { value: "off", label: "No tabs" },
              ]}
              hint="The slider shows up to 12 products. Tabs filter it by category."
            />
          )}
          {section.layout !== "grid" && (
            <div className="admin-form__field--full">
              <StoryFields story={section.story} onChange={set("story")} />
            </div>
          )}
        </div>
      );
    case "editorial":
      return (
        <div className="admin-form__grid">
          <TextField
            label="Heading"
            value={section.title}
            onChange={set("title")}
            max={120}
            required
          />
          <div className="admin-form__field--full">
            <TextField
              label="Paragraph"
              value={section.body}
              onChange={set("body")}
              max={1500}
              multiline
              rows={4}
            />
          </div>
          <TextField
            label="Button text"
            value={section.ctaLabel}
            onChange={set("ctaLabel")}
            max={40}
            hint="Leave empty for no button."
          />
          <LinkField
            label="Button link"
            value={section.ctaLink}
            onChange={set("ctaLink")}
          />
          <SelectField
            label="Image position"
            value={section.imageSide}
            onChange={set("imageSide")}
            options={[
              { value: "left", label: "Image on the left" },
              { value: "right", label: "Image on the right" },
            ]}
          />
          <SelectField
            label="Colour style"
            value={section.tone}
            onChange={set("tone")}
            options={TONE_OPTIONS}
            hint="Shown when there's no image."
          />
          <div className="admin-form__field--full">
            <ImageField
              value={section.image}
              onChange={set("image")}
              hint="Portrait photo (4:5) works best."
            />
          </div>
        </div>
      );
    case "text":
      return (
        <div className="admin-form__grid">
          <TextField
            label="Heading"
            value={section.heading}
            onChange={set("heading")}
            max={160}
          />
          <div className="admin-form__field--full">
            <TextField
              label="Text"
              value={section.body}
              onChange={set("body")}
              max={4000}
              multiline
              rows={6}
              hint="Leave a blank line between paragraphs."
            />
          </div>
        </div>
      );
    case "pillars":
      return (
        <ListEditor
          items={section.items}
          onChange={set("items")}
          max={6}
          itemLabel="Point"
          make={() => ({ title: "New point", body: "" })}
          render={(it, update) => (
            <div className="admin-form__grid">
              <TextField
                label="Title"
                value={it.title}
                onChange={(v) => update({ ...it, title: v })}
                max={60}
                required
              />
              <TextField
                label="Text"
                value={it.body}
                onChange={(v) => update({ ...it, body: v })}
                max={600}
                multiline
                rows={2}
              />
            </div>
          )}
        />
      );
    case "categoryShowcase":
      return <ShowcaseForm section={section} set={set} />;
    case "quote":
      return (
        <div className="admin-form__grid">
          <div className="admin-form__field--full">
            <TextField
              label="Quote"
              value={section.text}
              onChange={set("text")}
              max={400}
              multiline
              rows={2}
              required
            />
          </div>
          <TextField
            label="Attribution"
            value={section.cite}
            onChange={set("cite")}
            max={120}
          />
        </div>
      );
    default:
      return null;
  }
}

// Moving category showcase: each bag is a cut-out photo tied to a product
// (its category decides which rolling title it belongs to).
function useProductChoices() {
  const [products, setProducts] = useState([]);
  useEffect(() => {
    listProducts()
      .then((d) => setProducts(Array.isArray(d) ? d : d.items || []))
      .catch(() => setProducts([]));
  }, []);
  const productOptions = [
    { value: "", label: "Choose a product…" },
    ...products.map((p) => ({
      value: p.slug,
      label: `${p.name} · ${p.category}${p.isActive === false ? " (hidden)" : ""}`,
    })),
  ];
  const coloursOf = (slug) =>
    products
      .find((p) => p.slug === slug)
      ?.variants?.map((v) => v.colorway)
      .filter(Boolean) || [];
  return { productOptions, coloursOf };
}

// The colour-block tile that opens the product slider.
function StoryFields({ story, onChange }) {
  const { productOptions, coloursOf } = useProductChoices();
  const st = story || {
    enabled: false,
    eyebrow: "",
    title: "",
    text: "",
    ctaLabel: "",
    ctaLink: "",
    accent: "#8c1c2b",
    items: [],
  };
  const set = (k) => (v) => onChange({ ...st, [k]: v });
  return (
    <>
      <h4 className="admin-form__subhead">Opening tile</h4>
      <div className="admin-form__grid">
        <SelectField
          label="Show an opening tile"
          value={st.enabled ? "on" : "off"}
          onChange={(v) => onChange({ ...st, enabled: v === "on" })}
          options={[
            { value: "on", label: "Yes, before the products (on “All”)" },
            { value: "off", label: "No" },
          ]}
          hint="A colour block with a cut-out bag and a short line of copy."
        />
        <TextField
          label="Background colour"
          value={st.accent}
          onChange={set("accent")}
          max={7}
          placeholder="#8c1c2b"
          hint="A hex colour, e.g. #8c1c2b (deep red)."
        />
        {st.enabled && (
          <>
            <TextField
              label="Title"
              value={st.title}
              onChange={set("title")}
              max={120}
            />
            <div className="admin-form__field--full">
              <TextField
                label="Text"
                value={st.text}
                onChange={set("text")}
                max={400}
                multiline
                rows={2}
                hint="Hidden on phones to keep the tile compact."
              />
            </div>
            <TextField
              label="Button text"
              value={st.ctaLabel}
              onChange={set("ctaLabel")}
              max={40}
              hint="Leave empty for no button."
            />
            <LinkField
              label="Button link"
              value={st.ctaLink}
              onChange={set("ctaLink")}
            />
          </>
        )}
      </div>
      {st.enabled && (
        <BagList
          items={st.items || []}
          onChange={set("items")}
          max={6}
          productOptions={productOptions}
          coloursOf={coloursOf}
          hint="The bags take turns every few seconds; each opens its product page."
        />
      )}
    </>
  );
}

function BagList({ items, onChange, max, productOptions, coloursOf, hint }) {
  return (
    <>
      {hint && <p className="admin-form__hint">{hint}</p>}
      <ListEditor
        items={items}
        onChange={onChange}
        max={max}
        itemLabel="Bag"
        make={() => ({ product: "", colour: "", image: { src: "", alt: "" } })}
        render={(it, update) => {
          const colours = coloursOf(it.product);
          return (
            <div className="admin-form__grid">
              <SelectField
                label="Product"
                value={it.product}
                onChange={(v) => update({ ...it, product: v, colour: "" })}
                options={productOptions}
              />
              {colours.length ? (
                <SelectField
                  label="Colour it opens on"
                  value={it.colour}
                  onChange={(v) => update({ ...it, colour: v })}
                  options={[
                    { value: "", label: "Default colour" },
                    ...colours.map((c) => ({ value: c, label: c })),
                  ]}
                />
              ) : (
                <TextField
                  label="Colour it opens on"
                  value={it.colour}
                  onChange={(v) => update({ ...it, colour: v })}
                  max={60}
                  hint="Exactly as named in the product's colours; empty for the default."
                />
              )}
              <div className="admin-form__field--full">
                <ImageField
                  value={it.image}
                  onChange={(v) => update({ ...it, image: v })}
                  hint="A cut-out of the bag on a transparent or white background."
                />
              </div>
            </div>
          );
        }}
      />
    </>
  );
}

function ShowcaseForm({ section, set }) {
  const { productOptions, coloursOf } = useProductChoices();
  return (
    <>
      <div className="admin-form__grid">
        <TextField
          label="Heading (optional)"
          value={section.heading}
          onChange={set("heading")}
          max={120}
          hint="Left empty, it's read out to screen readers as “Shop by category”."
        />
        <TextField
          label="Colour of the big names"
          value={section.accent}
          onChange={set("accent")}
          max={7}
          placeholder="#8c1c2b"
          hint="A hex colour, e.g. #8c1c2b (deep red) or #0a0a0a (black)."
        />
        <SelectField
          label="Speed"
          value={section.speed || "normal"}
          onChange={set("speed")}
          options={[
            { value: "slow", label: "Slow" },
            { value: "normal", label: "Normal" },
            { value: "fast", label: "Fast" },
          ]}
        />
      </div>
      <p className="admin-form__hint">
        The rolling names are the categories of the bags below. Hidden products
        are skipped automatically.
      </p>
      <BagList
        items={section.items || []}
        onChange={set("items")}
        max={60}
        productOptions={productOptions}
        coloursOf={coloursOf}
      />
    </>
  );
}

// A reorderable list of sub-items (tiles, pillars, FAQ questions…).
export function ListEditor({ items, onChange, max, itemLabel, make, render }) {
  const move = (i, d) => {
    const next = [...items];
    [next[i], next[i + d]] = [next[i + d], next[i]];
    onChange(next);
  };
  return (
    <div className="web-list">
      {items.map((it, i) => (
        <div key={i} className="web-list__item">
          <div className="web-list__head">
            <strong>
              {itemLabel} {i + 1}
            </strong>
            <div className="web-list__tools">
              <button
                type="button"
                className="admin-btn admin-btn--ghost admin-btn--sm"
                disabled={i === 0}
                onClick={() => move(i, -1)}
                aria-label="Move up"
              >
                ↑
              </button>
              <button
                type="button"
                className="admin-btn admin-btn--ghost admin-btn--sm"
                disabled={i === items.length - 1}
                onClick={() => move(i, 1)}
                aria-label="Move down"
              >
                ↓
              </button>
              <button
                type="button"
                className="admin-btn admin-btn--ghost admin-btn--sm"
                disabled={items.length <= 1}
                onClick={() => onChange(items.filter((_, j) => j !== i))}
              >
                Remove
              </button>
            </div>
          </div>
          {render(it, (v) => onChange(items.map((x, j) => (j === i ? v : x))))}
        </div>
      ))}
      {items.length < max && (
        <button
          type="button"
          className="admin-btn admin-btn--ghost admin-btn--sm"
          onClick={() => onChange([...items, make()])}
        >
          + Add {itemLabel.toLowerCase()}
        </button>
      )}
    </div>
  );
}
