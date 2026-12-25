import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { accountApi } from "../lib/accountApi.js";
import { trackEvent } from "../lib/analytics.js";
import { ShopContext } from "./ShopContext.js";

// Guests keep their bag and wishlist in this browser; once signed in they
// live on the account (and follow the customer across devices). Signing in
// merges the browser copy into the account.
const BAG_KEY = "divelora_bag";
const WISH_KEY = "divelora_wishlist";

function readLocal(key) {
  try {
    const v = JSON.parse(localStorage.getItem(key) || "[]");
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

function writeLocal(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Private mode / storage full — the bag just won't persist.
  }
}

const EMPTY_BAG = { lines: [], count: 0, subtotal: "0.00", currency: "INR" };

export default function ShopProvider({ children }) {
  const [customer, setCustomer] = useState(undefined); // undefined = still checking
  const [bag, setBag] = useState(EMPTY_BAG);
  const [wishlistIds, setWishlistIds] = useState(() => new Set(readLocal(WISH_KEY)));
  const [bagOpen, setBagOpen] = useState(false);
  const [notice, setNotice] = useState(null);
  const guestBag = useRef(readLocal(BAG_KEY));
  const started = useRef(false);

  const refreshBag = useCallback(async (signedIn) => {
    try {
      if (signedIn) setBag(await accountApi.cart());
      else if (guestBag.current.length) setBag(await accountApi.cartPreview(guestBag.current));
      else setBag(EMPTY_BAG);
    } catch {
      // Keep what we have; the next action retries.
    }
  }, []);

  // After sign-in/up: move the guest bag + wishlist onto the account.
  const adoptCustomer = useCallback(
    async (c) => {
      setCustomer(c);
      if (!c) return;
      const items = guestBag.current;
      const localWish = readLocal(WISH_KEY);
      try {
        setBag(items.length ? await accountApi.mergeCart(items) : await accountApi.cart());
        const ids = localWish.length ? await accountApi.mergeWishlist(localWish) : (await accountApi.wishlist()).map((p) => p.id);
        setWishlistIds(new Set(ids));
        guestBag.current = [];
        writeLocal(BAG_KEY, []);
        writeLocal(WISH_KEY, []);
      } catch {
        // Not fatal: the account works; merge can be retried next sign-in.
      }
    },
    []
  );

  useEffect(() => {
    // Once per page load (React's development mode runs effects twice).
    if (started.current) return;
    started.current = true;
    accountApi
      .me()
      .then(async (c) => {
        setCustomer(c);
        if (c) await adoptCustomer(c);
        else await refreshBag(false);
      })
      .catch(() => {
        setCustomer(null);
        refreshBag(false);
      });
  }, [adoptCustomer, refreshBag]);

  const flash = useCallback((text) => {
    setNotice(text);
    setTimeout(() => setNotice((n) => (n === text ? null : n)), 3500);
  }, []);

  const setQuantity = useCallback(
    async (variantId, quantity) => {
      if (customer) {
        setBag(await accountApi.setCartQty(variantId, quantity));
      } else {
        const others = guestBag.current.filter((l) => l.variantId !== variantId);
        guestBag.current = quantity > 0 ? [...others, { variantId, quantity }] : others;
        writeLocal(BAG_KEY, guestBag.current);
        await refreshBag(false);
      }
    },
    [customer, refreshBag]
  );

  const addToBag = useCallback(
    async (variant, product, quantity = 1) => {
      const current = bag.lines.find((l) => l.variantId === variant.id)?.quantity || 0;
      await setQuantity(variant.id, Math.min(5, current + quantity));
      trackEvent("add_to_cart", { currency: product.currency, value: Number(variant.price) * quantity, items: [{ item_id: variant.sku, item_name: product.name, item_variant: variant.colorway }] });
      setBagOpen(true);
    },
    [bag.lines, setQuantity]
  );

  const clearBag = useCallback(() => {
    guestBag.current = [];
    writeLocal(BAG_KEY, []);
    setBag(EMPTY_BAG);
  }, []);

  const toggleWishlist = useCallback(
    async (product) => {
      const has = wishlistIds.has(product.id);
      const next = new Set(wishlistIds);
      if (has) next.delete(product.id);
      else next.add(product.id);
      setWishlistIds(next);
      try {
        if (customer) {
          if (has) await accountApi.removeWishlist(product.id);
          else await accountApi.addWishlist(product.id);
        } else {
          writeLocal(WISH_KEY, [...next]);
        }
        if (!has) {
          trackEvent("add_to_wishlist", { items: [{ item_id: product.styleCode, item_name: product.name }] });
          flash(customer ? "Saved to your wishlist" : "Saved to your wishlist — sign in to keep it on every device");
        }
      } catch (err) {
        setWishlistIds(wishlistIds);
        flash(err.message);
      }
    },
    [customer, wishlistIds, flash]
  );

  const signOut = useCallback(async () => {
    await accountApi.logout().catch(() => {});
    setCustomer(null);
    setWishlistIds(new Set());
    clearBag();
  }, [clearBag]);

  const value = useMemo(
    () => ({
      customer,
      setCustomer,
      signedIn: adoptCustomer,
      signOut,
      bag,
      bagItems: () => guestBag.current,
      addToBag,
      setQuantity,
      clearBag,
      refreshBag: () => refreshBag(!!customer),
      bagOpen,
      setBagOpen,
      wishlistIds,
      toggleWishlist,
      flash,
      notice,
    }),
    [customer, adoptCustomer, signOut, bag, addToBag, setQuantity, clearBag, refreshBag, bagOpen, wishlistIds, toggleWishlist, flash, notice]
  );

  return <ShopContext.Provider value={value}>{children}</ShopContext.Provider>;
}
