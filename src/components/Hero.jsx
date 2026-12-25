import { useState } from "react";
import SmartLink from "./SmartLink.jsx";
import ImagePanel from "./ImagePanel.jsx";
import "./Hero.css";

const LIGHT_BG_TONES = ["cream", "line"];

export default function Hero({
  title,
  subtitle,
  ctaLabel,
  ctaTo,
  tone = "charcoal",
  mediaUrl,
  mediaType,
  mediaSrcSet,
  posterUrl,
}) {
  const [mediaFailed, setMediaFailed] = useState(false);
  const onLight = LIGHT_BG_TONES.includes(tone);
  const showMedia = mediaUrl && !mediaFailed;

  return (
    <section className={"hero" + (onLight ? " hero--on-light" : "") + (showMedia ? " hero--has-media" : "")}>
      {showMedia ? (
        mediaType === "video" ? (
          <video
            className="hero__panel hero__media"
            src={mediaUrl}
            poster={posterUrl || undefined}
            autoPlay
            muted
            loop
            playsInline
            onError={() => setMediaFailed(true)}
          />
        ) : (
          <img
            className="hero__panel hero__media"
            src={mediaUrl}
            srcSet={mediaSrcSet}
            sizes={mediaSrcSet ? "100vw" : undefined}
            fetchPriority="high"
            alt=""
            onError={() => setMediaFailed(true)}
          />
        )
      ) : (
        <ImagePanel tone={tone} fill className="hero__panel" />
      )}
      <div className="hero__overlay container">
        <h1 className="hero__title">{title}</h1>
        {subtitle && <p className="hero__subtitle">{subtitle}</p>}
        {ctaLabel && ctaTo && (
          <SmartLink to={ctaTo} className="btn-gold hero__cta">
            {ctaLabel}
          </SmartLink>
        )}
      </div>
    </section>
  );
}
