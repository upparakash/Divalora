// "Was" price and percentage off, when a product is marked down.
export function saleInfo(product, price = product?.price) {
  const was = Number(product?.compareAtPrice);
  const now = Number(price);
  if (!was || !now || was <= now) return null;
  return { was, percent: Math.round(((was - now) / was) * 100) };
}
