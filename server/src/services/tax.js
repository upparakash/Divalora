// GST maths for prices that INCLUDE GST. For a price P at rate r%,
// the tax inside it is P − P / (1 + r/100). Within the seller's state it is
// split equally into CGST and SGST; to other states it is IGST.

const round2 = (n) => Math.round(n * 100) / 100;

export function taxIncluded(amount, ratePercent) {
  const r = Number(ratePercent) || 0;
  if (!r) return 0;
  return round2(amount - amount / (1 + r / 100));
}

export function splitGst(taxAmount, { sellerState, buyerState }) {
  const intra = sellerState && buyerState && sellerState === buyerState;
  if (intra) {
    const half = round2(taxAmount / 2);
    return { cgst: half, sgst: round2(taxAmount - half), igst: 0, intraState: true };
  }
  return { cgst: 0, sgst: 0, igst: round2(taxAmount), intraState: false };
}

export { round2 };
