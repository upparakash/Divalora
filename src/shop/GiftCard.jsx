import { useEffect, useState } from "react";
import { engagementApi } from "../lib/accountApi.js";
import ScratchCard from "../components/scratch/ScratchCard.jsx";

// The shopper's scratch-card gift, when a campaign is running and their code
// hasn't been used yet.
export default function GiftCard({ title = "Your gift", className = "" }) {
  const [card, setCard] = useState(null);
  useEffect(() => {
    let live = true;
    engagementApi
      .scratchCard()
      .then((c) => live && setCard(c && !c.used ? c : null))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);
  if (!card) return null;
  return (
    <section className={`gift-card ${className}`}>
      <h2>{title}</h2>
      <ScratchCard card={card} onChange={setCard} compact />
    </section>
  );
}
