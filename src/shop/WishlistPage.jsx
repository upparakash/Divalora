import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import Seo from "../components/Seo.jsx";
import ProductGrid from "../components/ProductGrid.jsx";
import { accountApi } from "../lib/accountApi.js";
import { useShop } from "./ShopContext.js";

export default function WishlistPage() {
  const shop = useShop();
  const [items, setItems] = useState(null);
  const ids = [...shop.wishlistIds].join(",");

  useEffect(() => {
    if (shop.customer === undefined) return;
    const load = shop.customer ? accountApi.wishlist() : accountApi.wishlistPreview([...shop.wishlistIds]);
    load.then(setItems).catch(() => setItems([]));
  }, [shop.customer, ids]); // eslint-disable-line react-hooks/exhaustive-deps

  // Hearts removed on this page disappear immediately.
  const visible = items?.filter((p) => shop.wishlistIds.has(p.id));

  return (
    <div className="shop-page">
      <Seo title="Wishlist" noindex />
      <div className="container">
        <h1 className="shop-page__title">Wishlist</h1>
        <p className="shop-page__sub">
          {!shop.customer && shop.customer !== undefined ? (
            <>
              Saved on this device. <Link to="/account?next=/wishlist">Sign in</Link> to keep your wishlist everywhere.
            </>
          ) : (
            "The pieces you've saved."
          )}
        </p>
      </div>
      {!visible ? (
        <div className="products-skeleton" aria-hidden="true" />
      ) : visible.length === 0 ? (
        <div className="container shop-empty">
          <p>Your wishlist is empty. Tap the heart on any bag to save it here.</p>
          <Link to="/handbags" className="btn-outline">
            Discover Handbags
          </Link>
        </div>
      ) : (
        <ProductGrid items={visible} />
      )}
    </div>
  );
}
