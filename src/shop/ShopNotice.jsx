import { useShop } from "./ShopContext.js";

// Small confirmation that appears at the bottom of the screen.
export default function ShopNotice() {
  const shop = useShop();
  if (!shop?.notice) return null;
  return (
    <div className="shop-notice" role="status">
      {shop.notice}
    </div>
  );
}
