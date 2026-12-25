import { Link } from "react-router-dom";

const AREAS = [
  { to: "/admin/website/home", title: "Home page", text: "Hero, category tiles, product showcase and story sections." },
  { to: "/admin/website/about", title: "About page", text: "Your brand story, pillars and images." },
  { to: "/admin/website/shop", title: "Shop page", text: "Banner and introduction on the Handbags listing." },
  { to: "/admin/banners", title: "Banners", text: "Image and video slides at the top of Home, Handbags and About." },
  { to: "/admin/website/announcement", title: "Announcement bar", text: "A message strip above the header, e.g. a delivery offer." },
  { to: "/admin/website/experience", title: "Pop-up & assistant", text: "Welcome pop-up after sign-in, and the AI shopping assistant." },
  { to: "/admin/offers", title: "Offers", text: "Bag offer, promo codes and the scratch-card gift." },
  { to: "/admin/website/faq", title: "FAQ", text: "Questions and answers on the FAQ page." },
  { to: "/admin/website/images", title: "Image library", text: "Upload and organise photos for your pages." },
  { to: "/admin/settings", title: "Store settings", text: "Contact details, social links, policies and analytics." },
  { to: "/admin/products", title: "Products", text: "Bags, photos, prices, options and stock." },
];

export default function WebsiteHome() {
  return (
    <>
      <div className="admin__toolbar">
        <div>
          <h1>Website</h1>
          <p className="crm-muted">Everything customers see — change it here, no developer needed.</p>
        </div>
        <a className="admin-btn admin-btn--ghost" href="/" target="_blank" rel="noreferrer">
          View website ↗
        </a>
      </div>
      <div className="web-areas">
        {AREAS.map((a) => (
          <Link key={a.to} to={a.to} className="crm-quick__btn web-areas__item">
            <span>
              <strong>{a.title}</strong>
              <small>{a.text}</small>
            </span>
          </Link>
        ))}
      </div>
    </>
  );
}
