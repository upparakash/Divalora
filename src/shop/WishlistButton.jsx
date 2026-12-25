import { useShop } from "./ShopContext.js";
import { HeartIcon } from "./icons.jsx";
import "./shop.css";

// Heart toggle used on product cards and the product page.
export default function WishlistButton({ product, className = "", withLabel = false }) {
  const shop = useShop();
  if (!shop) return null;
  const saved = shop.wishlistIds.has(product.id);
  return (
    <button
      type="button"
      className={`wish-btn${saved ? " is-saved" : ""} ${className}`}
      aria-pressed={saved}
      aria-label={saved ? `Remove ${product.name} from wishlist` : `Save ${product.name} to wishlist`}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        shop.toggleWishlist(product);
      }}
    >
      <HeartIcon filled={saved} />
      {withLabel && <span>{saved ? "Saved" : "Save"}</span>}
    </button>
  );
}
