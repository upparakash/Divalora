import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import Accordion from "../components/Accordion.jsx";
import ProductGrid from "../components/ProductGrid.jsx";
import Seo from "../components/Seo.jsx";
import LeadForm from "../components/LeadForm.jsx";
import VariantPicker from "../shop/VariantPicker.jsx";
import WishlistButton from "../shop/WishlistButton.jsx";
import ProductStage from "./pdp/ProductStage.jsx";
import ReviewsPanel from "../shop/ReviewsPanel.jsx";
import Stars from "../components/Stars.jsx";
import { engagementApi } from "../lib/accountApi.js";
import { WhatsAppIcon } from "../components/WhatsAppButton.jsx";
import { storeWhatsAppUrl } from "../lib/whatsapp.js";
import { trackEvent } from "../lib/analytics.js";
import { openChat, setChatContext } from "../lib/chatContext.js";
import { siteContent } from "../lib/siteConfig.js";
import { productJsonLd } from "../lib/structuredData.js";
import NotFound from "./NotFound.jsx";
import { getProduct, getProducts, productImageUrl } from "../lib/api.js";
import { categorySlugFromLabel } from "../lib/categories.js";
import { formatPrice } from "../lib/format.js";
import "./ProductDetail.css";
import "../shop/reviews.css";

export default function ProductDetail() {
  const { slug } = useParams();
  // ?colour=Lime opens the page on that colour (used by the homepage showcase).
  const [searchParams] = useSearchParams();
  const wantedColour = searchParams.get("colour");
  const [product, setProduct] = useState(null);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState(null);
  const [activeImage, setActiveImage] = useState(0);
  const [related, setRelated] = useState(null);
  const [brokenImages, setBrokenImages] = useState(() => new Set());
  const [enquiryOpen, setEnquiryOpen] = useState(false);
  const [variantId, setVariantId] = useState(null);
  const detailsRef = useRef(null);
  const [reviewsOpen, setReviewsOpen] = useState(null); // null | "read" | "write"
  const [rating, setRating] = useState(null);
  const [like, setLike] = useState(null);
  const closeReviews = useCallback(() => setReviewsOpen(null), []);
  const onSummary = useCallback((s) => setRating({ avg: s.avg, count: s.count }), []);

  // Tell the chat assistant which bag and colour are on screen.
  useEffect(() => {
    if (!product) return;
    const v = product.variants?.find((x) => x.id === variantId) || product.variants?.[0];
    setChatContext({ product: product.slug, colour: v?.colorway || null });
    return () => setChatContext({});
  }, [product, variantId]);

  useEffect(() => {
    setProduct(null);
    setNotFound(false);
    setError(null);
    setActiveImage(0);
    setRelated(null);
    setBrokenImages(new Set());
    setEnquiryOpen(false);
    setVariantId(null);
    setReviewsOpen(null);
    setRating(null);
    setLike(null);

    getProduct(slug)
      .then((p) => {
        setProduct(p);
        const wanted = wantedColour && p.variants?.find((v) => v.colorway?.toLowerCase() === wantedColour.toLowerCase());
        if (wanted) setVariantId(wanted.id);
        setRating({ avg: Number(p.ratingAvg) || 0, count: p.ratingCount || 0 });
      })
      .catch((err) => {
        if (err.status === 404) setNotFound(true);
        else setError(err.message);
      });
  }, [slug, wantedColour]);

  useEffect(() => {
    let live = true;
    engagementApi
      .like(slug)
      .then((l) => live && setLike(l))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [slug]);

  async function toggleLike() {
    if (!like) return;
    const next = !like.liked;
    setLike({ liked: next, count: Math.max(0, like.count + (next ? 1 : -1)) });
    try {
      setLike(await engagementApi.setLike(slug, next));
    } catch {
      setLike(like);
    }
  }

  useEffect(() => {
    if (!product) return;
    getProducts({ category: product.category, excludeSlug: product.slug, limit: 4 })
      .then((data) => setRelated(data.items))
      .catch(() => setRelated([]));
  }, [product]);

  if (notFound) return <NotFound />;
  if (error) return <p className="container products-state">Couldn't load this product — {error}</p>;

  if (!product) {
    // Mirrors the loaded layout's structure/heights so the real content
    // doesn't shove the footer down once it arrives (see development.md's
    // Phase 6 CLS fix).
    return (
      <div className="pdp" aria-busy="true">
        <div className="pdp__breadcrumb container">&nbsp;</div>
        <div className="pdp__layout container">
          <div className="pdp__gallery">
            <div className="pdp__main-image" />
          </div>
          <div className="pdp__info">
            <div className="pdp__skel-line pdp__skel-line--title" />
            <div className="pdp__skel-line pdp__skel-line--price" />
            <div className="pdp__skel-line pdp__skel-line--text" />
            <div className="pdp__skel-line pdp__skel-line--text" />
            <div className="pdp__skel-line pdp__skel-line--text short" />
          </div>
        </div>
        <div className="products-skeleton" aria-hidden="true" />
      </div>
    );
  }

  const images = product.images || [];
  const chosenVariant = product.variants?.find((v) => v.id === variantId) || product.variants?.[0];
  // A colour with its own photos shows just those; otherwise all photos.
  const variantImages = chosenVariant?.images?.length ? chosenVariant.images : null;
  const validIndices = images
    .map((_, i) => i)
    .filter((i) => !brokenImages.has(i) && (!variantImages || variantImages.includes(images[i])));
  const effectiveActive = validIndices.includes(activeImage) ? activeImage : validIndices[0];
  const mainImage = effectiveActive !== undefined ? productImageUrl(product, effectiveActive) : null;
  const categorySlug = categorySlugFromLabel(product.category);
  const waUrl = storeWhatsAppUrl(
    `Hello DIVELORA, I'm interested in the ${product.name} (style ${product.styleCode}). ${window.location.origin}/product/${product.slug}`
  );

  function markBroken(index) {
    setBrokenImages((prev) => new Set(prev).add(index));
  }

  const style = chosenVariant?.sku || product.styleCode;
  const accordionItems = [
    {
      title: "Product details",
      content: (
        <>
          {product.description && <p>{product.description}</p>}
          {product.details?.length > 0 && (
            <ul>
              {product.details.map((d) => (
                <li key={d}>{d}</li>
              ))}
            </ul>
          )}
          {style && <p className="pdp__style">Style {style}</p>}
        </>
      ),
    },
  ];
  if (product.material) accordionItems.push({ title: "Materials & care", content: <p>{product.material}</p> });
  if (product.dimensions) accordionItems.push({ title: "Size", content: <p>{product.dimensions}</p> });
  accordionItems.push({
    title: "Delivery & returns",
    content: (
      <p>
        Delivery times and charges depend on where you are; see <Link to="/policies/shipping">Shipping &amp; Delivery</Link>. Returns and exchanges are explained in{" "}
        <Link to="/policies/returns">Returns &amp; Exchanges</Link>.
      </p>
    ),
  });

  return (
    <div className="pdp">
      <Seo
        title={product.name}
        description={product.description || `${product.name} — ${product.category} by DIVELORA.`}
        image={mainImage ? (mainImage.startsWith("http") ? mainImage : `${window.location.origin}${mainImage}`) : undefined}
        type="product"
        jsonLd={productJsonLd(product, window.location.origin)}
      />
      <ProductStage
        product={product}
        indices={validIndices}
        priceText={product.priceOnRequest ? "Price on request" : formatPrice(chosenVariant?.price ?? product.price, product.currency)}
        onBroken={markBroken}
        onDetails={() => detailsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })}
        onContact={() => {
          setEnquiryOpen(true);
          trackEvent("enquiry_open", { item_id: product.styleCode, item_name: product.name, location: "stage" });
          detailsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
        }}
      />
      <div className="pdp__breadcrumb container" ref={detailsRef}>
        <Link to="/">Home</Link> / <Link to="/handbags">Handbags</Link>
        {categorySlug && (
          <>
            {" / "}
            <Link to={`/handbags/${categorySlug}`}>{product.category}</Link>
          </>
        )}
        {" / "}
        <span>{product.name}</span>
      </div>

      <div className="pdp__layout pdp__layout--split container">

        <div className="pdp__info">
          <div className="pdp__title-row">
            <h1>{product.name}</h1>
            <WishlistButton product={product} className="pdp__heart" />
          </div>
          <div className="pdp-meta">
            <button type="button" className="pdp-rating" onClick={() => setReviewsOpen(rating?.count ? "read" : "write")}>
              <Stars value={rating?.avg || 0} size={13} />
              <span>{rating?.count ? `${rating.avg.toFixed(1)} · ${rating.count} ${rating.count === 1 ? "review" : "reviews"}` : "Be the first to review"}</span>
            </button>
            {like && (
              <button type="button" className={`pdp-like${like.liked ? " is-liked" : ""}`} onClick={toggleLike} aria-pressed={like.liked} aria-label={like.liked ? "Unlike this bag" : "Like this bag"}>
                <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">
                  <path d="M7 11v9H4v-9zM7 11l4-8c1.5 0 2.5 1 2.5 2.5V9h5.2c1.2 0 2.1 1.1 1.8 2.3l-1.7 7.2c-.2.9-1 1.5-1.9 1.5H7" stroke="currentColor" strokeWidth="1.4" fill={like.liked ? "currentColor" : "none"} strokeLinejoin="round" />
                </svg>
                {like.count > 0 ? like.count.toLocaleString("en-IN") : "Like"}
              </button>
            )}
          </div>
          <VariantPicker
            product={product}
            selected={chosenVariant?.id}
            onSelect={(id) => {
              setVariantId(id);
              setActiveImage(0);
            }}
          />

          <div className="pdp__enquiry">
            {!enquiryOpen ? (
              <div className="pdp__enquiry-actions">
                <button
                  className={`pdp__cta${product.priceOnRequest ? " pdp__cta--primary" : ""}`}
                  onClick={() => {
                    setEnquiryOpen(true);
                    trackEvent("enquiry_open", { item_id: product.styleCode, item_name: product.name });
                  }}
                >
                  Enquire About This Bag
                </button>
                {siteContent("assistant")?.enabled && (
                  <button
                    type="button"
                    className="pdp__cta"
                    onClick={() => {
                      openChat(`Tell me about the ${product.name}${chosenVariant?.colorway ? ` in ${chosenVariant.colorway}` : ""}`);
                      trackEvent("assistant_open", { location: "product", item_id: product.styleCode });
                    }}
                  >
                    <span className="pdp__lora" aria-hidden="true">{(siteContent("assistant")?.name || "Lora").slice(0, 1)}</span>
                    Ask {siteContent("assistant")?.name || "Lora"} about this bag
                  </button>
                )}
                {waUrl && (
                  <a
                    className="pdp__textlink"
                    href={waUrl}
                    target="_blank"
                    rel="noreferrer"
                    onClick={() => trackEvent("whatsapp_click", { location: "product", item_id: product.styleCode })}
                  >
                    <WhatsAppIcon size={16} /> Ask on WhatsApp
                  </a>
                )}
              </div>
            ) : (
              <>
                <h2 className="pdp__enquiry-title">Enquire About This Bag</h2>
                <LeadForm
                  key={product.slug}
                  type="enquiry"
                  productSlug={product.slug}
                  messageLabel="Your question (optional)"
                  submitLabel="Send Enquiry"
                  successMessage={`Thank you for your interest in the ${product.name}. A DIVELORA Client Advisor will contact you shortly.`}
                />
              </>
            )}
          </div>

        </div>
        <div className="pdp__more">
          <Accordion items={accordionItems} />
          <button type="button" className="pdp-reviews-link" onClick={() => setReviewsOpen("read")}>
            <span>Reviews ({rating?.count || 0})</span>
            <Stars value={rating?.avg || 0} size={12} />
          </button>
        </div>
      </div>
      <ReviewsPanel product={product} open={!!reviewsOpen} startWriting={reviewsOpen === "write"} onClose={closeReviews} onSummary={onSummary} />

      {related === null && <div className="products-skeleton" aria-hidden="true" />}
      {related && related.length > 0 && (
        <div className="pdp__related">
          <h2 className="container">You May Also Like</h2>
          <ProductGrid items={related} />
        </div>
      )}
    </div>
  );
}
