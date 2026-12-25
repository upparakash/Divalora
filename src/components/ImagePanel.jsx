import { useState } from "react";
import "./ImagePanel.css";

const TONES = ["gold", "charcoal", "cream", "line", "ink"];

export default function ImagePanel({
  tone = "cream",
  ratio = "4 / 5",
  caption,
  title,
  className = "",
  fill = false,
  image,
  srcSet,
  sizes = "(max-width: 900px) 100vw, 50vw",
  alt = "",
}) {
  const [imageFailed, setImageFailed] = useState(false);
  const safeTone = TONES.includes(tone) ? tone : "cream";
  const showImage = image && !imageFailed;

  return (
    <div
      className={`panel panel--${safeTone} ${showImage ? "panel--photo" : ""} ${className}`}
      style={fill ? undefined : { aspectRatio: ratio }}
    >
      {showImage ? (
        <img
          className="panel__image"
          src={image}
          srcSet={srcSet}
          sizes={srcSet ? sizes : undefined}
          alt={alt}
          loading="lazy"
          onError={() => setImageFailed(true)}
        />
      ) : (
        <div className="panel__monogram" aria-hidden="true">
          D
        </div>
      )}
      {(title || caption) && (
        <div className="panel__text">
          {caption && <span className="panel__caption">{caption}</span>}
          {title && <span className="panel__title">{title}</span>}
        </div>
      )}
    </div>
  );
}
