import SmartLink from "./SmartLink.jsx";
import ImagePanel from "./ImagePanel.jsx";
import "./EditorialSplit.css";

export default function EditorialSplit({
  title,
  copy,
  ctaLabel,
  ctaTo,
  tone = "gold",
  image,
  imageSrcSet,
  imageAlt,
  reverse = false,
}) {
  return (
    <section className={"editorial container" + (reverse ? " editorial--reverse" : "")}>
      <div className="editorial__media">
        <ImagePanel tone={tone} ratio="4 / 5" image={image} srcSet={imageSrcSet} alt={imageAlt} />
      </div>
      <div className="editorial__copy">
        <h2>{title}</h2>
        {copy && <p>{copy}</p>}
        {ctaLabel && ctaTo && (
          <SmartLink to={ctaTo} className="btn-outline editorial__cta">
            {ctaLabel}
          </SmartLink>
        )}
      </div>
    </section>
  );
}
