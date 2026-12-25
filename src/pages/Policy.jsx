import { useEffect, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import Seo from "../components/Seo.jsx";
import NotFound from "./NotFound.jsx";
import { siteContent, siteSettings } from "../lib/siteConfig.js";
import { formatPrice } from "../lib/format.js";
import { siteConfig } from "../lib/siteConfig.js";
import { getMarket, localAmount } from "../lib/market.js";
import { countryName } from "../lib/countries.js";
import { openCookiePreferences } from "../lib/analytics.js";
import "./Policy.css";

// Last time the wording below changed (pages with their own `updated` override
// it). Update when editing a policy. Wording is drafted in code pending review by
// a lawyer.
const UPDATED = "5 December 2026";

function formatPhoneDisplay(p) {
  const m = p && /^\+91(\d{5})(\d{5})$/.exec(p);
  return m ? `+91 ${m[1]} ${m[2]}` : p;
}

// "Contact Client Services" with whatever contact details are configured.
function ContactLine({ s }) {
  const parts = [];
  if (s.supportEmail) parts.push(<a key="e" href={`mailto:${s.supportEmail}`}>{s.supportEmail}</a>);
  if (s.supportPhone) parts.push(<a key="p" href={`tel:${s.supportPhone}`}>{formatPhoneDisplay(s.supportPhone)}</a>);
  if (s.whatsappNumber) parts.push(<a key="w" href={`https://wa.me/${s.whatsappNumber.replace(/\D/g, "")}`} target="_blank" rel="noreferrer">WhatsApp</a>);
  return (
    <>
      our Client Services team
      {parts.length > 0 && (
        <>
          {" "}({parts.reduce((acc, el, i) => (i ? [...acc, " · ", el] : [el]), [])})
        </>
      )}{" "}
      or through our <Link to="/contact">Contact Us</Link> page
    </>
  );
}

function BusinessBlock({ s }) {
  if (!s.legalName && !s.businessAddress && !s.gstin) return null;
  return (
    <address className="policy__business">
      {s.legalName && <strong>{s.legalName}</strong>}
      {s.businessAddress && <span>{s.businessAddress}</span>}
      {s.gstin && <span>GSTIN: {s.gstin}</span>}
    </address>
  );
}

const PAGES = {
  shipping: {
    title: "Shipping & Delivery",
    description: "How DIVELORA ships across India and worldwide — dispatch times, delivery charges, duties and tracking.",
    body: (s) => (
      <>
        <p>We deliver across India and to many countries worldwide. Every DIVELORA piece is inspected, wrapped in its dust bag and packed in our signature box before it leaves us.</p>
        <h2>Dispatch</h2>
        <p>
          {s.dispatchDays != null
            ? `Orders are dispatched within ${s.dispatchDays} business day${s.dispatchDays === 1 ? "" : "s"} of confirmation.`
            : "Orders are dispatched as soon as they are confirmed; your Client Advisor will share the expected dispatch date."}{" "}
          Business days are Monday to Saturday, excluding public holidays.
        </p>
        <h2>Delivery charges</h2>
        <p>
          {s.shippingFee === 0
            ? "Delivery within India is complimentary on every order."
            : s.shippingFee != null
              ? `Within India, standard delivery costs ${formatPrice(s.shippingFee)}${s.freeShippingAbove != null ? `, and is complimentary on orders above ${formatPrice(s.freeShippingAbove)}` : ""}.`
              : s.freeShippingAbove != null
                ? `Delivery within India is complimentary on orders above ${formatPrice(s.freeShippingAbove)}.`
                : "Any delivery charge is confirmed with you before you pay."}
        </p>
        <h2>Delivery times</h2>
        <p>Most metro cities receive orders within 2–5 business days of dispatch, and other locations within 4–8 business days. Remote PIN codes may take longer. You will receive tracking details as soon as your order ships.</p>
        <InternationalShipping />
        <h2>Receiving your order</h2>
        <p>Please check that the outer packaging is intact before accepting the delivery. If it appears damaged or tampered with, refuse the parcel and contact us immediately so we can resolve it for you.</p>
        <h2>Questions</h2>
        <p>For help with a delivery, contact <ContactLine s={s} />.</p>
      </>
    ),
  },
  returns: {
    title: "Returns & Exchanges",
    description: "DIVELORA's returns and exchange policy for handbags purchased in India.",
    body: (s) => (
      <>
        <p>We want you to love your DIVELORA piece. If something isn't right, we're here to help.</p>
        <h2>Return window</h2>
        <p>
          {s.returnWindowDays != null && s.returnWindowDays > 0
            ? `You may request a return or exchange within ${s.returnWindowDays} day${s.returnWindowDays === 1 ? "" : "s"} of delivery.`
            : s.returnWindowDays === 0
              ? "All sales are final, except for items that arrive damaged or are not what you ordered."
              : "Please contact us as soon as possible after delivery to request a return or exchange; your Client Advisor will confirm the window that applies to your order."}
        </p>
        <h2>Condition</h2>
        <p>Items must be unused and returned in their original condition, with all tags attached and with the original dust bag, box, authenticity card and any accessories. We inspect every return; items showing signs of use, damage or alteration cannot be accepted.</p>
        <h2>Items that can't be returned</h2>
        <ul>
          <li>Personalised, monogrammed or made-to-order pieces</li>
          <li>Items purchased on final sale</li>
          <li>Gift cards</li>
        </ul>
        <h2>How to return</h2>
        <ol>
          <li>Contact <ContactLine s={s} /> with your order details and the reason for the return.</li>
          <li>We arrange a pickup from your address or share the return instructions.</li>
          <li>Once the item reaches us and passes inspection, we confirm your refund or exchange.</li>
        </ol>
        <h2>Refunds</h2>
        <p>Approved refunds are made to the original payment method within 7–10 business days of the item passing inspection. Your bank may take a few additional days to show the credit.</p>
        <h2>Damaged or incorrect items</h2>
        <p>If your order arrives damaged or isn't what you ordered, please contact us within 48 hours of delivery with photos of the item and packaging. We will replace it or refund you in full, including any delivery charges.</p>
      </>
    ),
  },
  // Long-form pages (privacy, terms) use `sections` and get the numbered
  // table of contents. Wording is drafted in code pending review by a lawyer.
  privacy: {
    title: "Privacy Policy",
    updated: "23 December 2026",
    description: "How DIVELORA collects, uses, shares and protects your personal data, and the choices you have.",
    intro: (s) => (
      <p>
        Your privacy matters to us. This policy explains, in plain language, what personal data {s.legalName || "DIVELORA"} ("DIVELORA", "we", "us")
        collects when you use this website, why we collect it, who we share it with and the rights you have. It is written in line with India's
        Digital Personal Data Protection Act, 2023 ("DPDP Act") and other applicable Indian law. Under the DPDP Act we are the "Data Fiduciary" for
        your personal data, and you are the "Data Principal".
      </p>
    ),
    sections: (s) => [
      {
        id: "who-we-are",
        title: "Who we are",
        body: (
          <>
            <p>
              This website is operated by {s.legalName || "DIVELORA"}
              {s.businessAddress ? `, ${s.businessAddress}` : ""}. If you have any question about this policy or your personal data, contact{" "}
              <ContactLine s={s} />.
            </p>
            <BusinessBlock s={s} />
          </>
        ),
      },
      {
        id: "what-we-collect",
        title: "Personal data we collect",
        body: (
          <>
            <p>We collect only what we need to run our boutique and look after you:</p>
            <ul>
              <li>
                <strong>Your account.</strong> You need to sign in before browsing the shop. When you create an account we collect your name and your
                email address and/or mobile number. If you sign in with a password, we store only a secure, one-way hash of it — never the password
                itself. If you choose Google sign-in, Google shares your name, email address and Google account identifier with us; we never see your
                Google password.
              </li>
              <li>
                <strong>Orders and delivery.</strong> The items you buy, your delivery and billing addresses, phone number, order history and, where you
                provide them, GST details for your invoice.
              </li>
              <li>
                <strong>Payments.</strong> Payments are handled by our payment partner, Razorpay. We receive the payment status and reference — we do not
                receive or store your full card number, UPI PIN or banking passwords.
              </li>
              <li>
                <strong>Reviews and star ratings</strong> that you submit for a product.
              </li>
              <li>
                <strong>Likes and wishlist.</strong> The pieces you like or save to your wishlist.
              </li>
              <li>
                <strong>Shopping assistant chats.</strong> The messages you exchange with Lora, our AI shopping assistant (see section 5).
              </li>
              <li>
                <strong>Promotions.</strong> Promo codes issued to your account (for example through a scratch card) and the coupons used on your orders.
              </li>
              <li>
                <strong>Approximate location.</strong> Your country and, in India, your state (see section 4).
              </li>
              <li>
                <strong>Enquiries and newsletter.</strong> Your name, contact details and message when you enquire about a product, use the Contact Us
                form or join our newsletter.
              </li>
              <li>
                <strong>Device and usage information.</strong> Basic technical information your browser sends to deliver the site and keep it secure,
                and — only if you allow analytics cookies — information about how you use the site (see section 9).
              </li>
            </ul>
          </>
        ),
      },
      {
        id: "how-we-use",
        title: "How we use your personal data",
        body: (
          <>
            <ul>
              <li>To create and secure your account and keep you signed in</li>
              <li>To process, deliver and support your orders, returns and after-sales care</li>
              <li>To show your reviews and ratings on our product pages, and keep your likes and wishlist</li>
              <li>To answer your questions — through Client Services, WhatsApp, email or our shopping assistant</li>
              <li>To issue and apply promotions and prevent their misuse</li>
              <li>To send order updates by email or SMS, and our newsletter if you subscribed (you can unsubscribe at any time)</li>
              <li>To understand, in aggregated form, which pieces are popular and where, and to improve our website and collections</li>
              <li>To protect our website and customers against fraud and abuse</li>
              <li>To meet our legal, tax and accounting obligations</li>
            </ul>
            <p>
              We process your personal data on the basis of your consent, which you give when you create an account, place an order or choose your
              cookie settings, and for the legitimate uses permitted by the DPDP Act — for example, fulfilling an order you have asked for or complying
              with the law. We do not use your data for automated decisions that have legal or similarly significant effects on you.
            </p>
          </>
        ),
      },
      {
        id: "location",
        title: "Approximate location and statistics",
        body: (
          <>
            <p>
              We record an approximate location for your account — your country and, in India, your state. We take it from your delivery or saved
              address. If you have none, we estimate it from your IP address using an offline lookup database that runs on our own servers; your IP
              address is not sent to a third party for this and is not stored as part of your location.
            </p>
            <p>
              We use this only to produce aggregated statistics for our team — for example, the number of likes, wishlist adds, orders and sales in each
              region. These statistics do not identify you and are never used for advertising.
            </p>
          </>
        ),
      },
      {
        id: "assistant",
        title: "Lora, our AI shopping assistant",
        body: (
          <>
            <p>
              Lora is an AI shopping assistant that answers questions about our pieces, orders and services. When you chat with Lora, your messages — and,
              so that Lora can help with your orders, a short summary of your own recent orders — are sent to Anthropic, the AI provider that generates
              Lora's replies. Anthropic acts as our processor: it handles this data on our behalf and under our instructions to provide the service.
            </p>
            <ul>
              <li>Your chat history is stored with your account so that you can pick up the conversation later.</li>
              <li>You can clear your chat history at any time from the chat panel.</li>
              <li>
                Lora can make mistakes. Please do not share sensitive personal data in the chat — such as card or bank details, passwords, health or
                identity-document information.
              </li>
              <li>For anything Lora can't resolve, our Client Services team is always available.</li>
            </ul>
          </>
        ),
      },
      {
        id: "reviews",
        title: "Reviews, ratings, likes and wishlist",
        body: (
          <>
            <p>
              When you submit a review or star rating, we check it before it is published. Published reviews are public and show your first name and the
              initial of your last name (for example, "Priya S."), together with your rating, your review and its date. Your email address and phone
              number are never shown. You can ask us to remove your review at any time.
            </p>
            <p>
              Your likes and wishlist are private to your account. We use them to keep your saved pieces and, in aggregated form, to understand which
              pieces are popular.
            </p>
          </>
        ),
      },
      {
        id: "promotions",
        title: "Promotions and offers",
        body: (
          <p>
            Promo codes, such as the one revealed on a scratch card, are generated for your account and can only be used as described in the offer. When
            you use a coupon, we record it with your order so we can apply the discount, honour our offers' terms and prevent misuse.
          </p>
        ),
      },
      {
        id: "sharing",
        title: "Who we share it with",
        body: (
          <>
            <p>We never sell your personal data. We share it only with trusted service providers who help us run our business, and only as needed:</p>
            <ul>
              <li><strong>Razorpay</strong> — to process payments securely</li>
              <li><strong>Shiprocket and courier partners</strong> — to deliver your orders and returns</li>
              <li><strong>Anthropic</strong> — to generate replies from our AI shopping assistant</li>
              <li><strong>Google</strong> — if you use Google sign-in, and for Google Analytics if you allow analytics cookies</li>
              <li><strong>Email, SMS and WhatsApp providers</strong> — to send order updates and replies to your messages</li>
              <li><strong>Hosting and IT providers</strong> — to run and secure our website and systems</li>
            </ul>
            <p>
              These providers act on our behalf, under obligations to keep your data secure and use it only for the service they provide to us. Some of
              them may process data outside India, in which case we rely on the safeguards required by Indian law. We may also disclose information where
              the law requires it, or to protect our rights, customers or business.
            </p>
          </>
        ),
      },
      {
        id: "cookies",
        title: "Cookies and local storage",
        body: (
          <>
            <p>
              Our website uses cookies and similar technologies such as your browser's local storage. When you first visit, we ask for your choice. The
              categories are:
            </p>
            <ul>
              <li>
                <strong>Strictly necessary</strong> — always active. They keep you signed in, remember your bag, protect the site and remember your cookie
                choice.
              </li>
              <li>
                <strong>Functional</strong> — only with your permission. They remember whether the shopping assistant panel is open, pieces you recently
                viewed and pop-ups you have dismissed.
              </li>
              <li>
                <strong>Analytics / Performance</strong> — only with your permission. Google Analytics 4, with IP anonymisation and advertising features
                switched off, helps us understand how the site is used.
              </li>
              <li>
                <strong>Marketing / Targeting</strong> — not used at present. We will ask for your permission before using any.
              </li>
            </ul>
            <p>You can change or withdraw your choice at any time, here or from "Cookie preferences" at the bottom of every page.</p>
            <p>
              <button type="button" className="btn-outline policy__cookie-btn" onClick={openCookiePreferences}>
                Cookie preferences
              </button>
            </p>
          </>
        ),
      },
      {
        id: "retention",
        title: "How long we keep it",
        body: (
          <ul>
            <li>Account information, likes, wishlist and chat history — for as long as your account is open; you can clear chat history at any time</li>
            <li>Order, payment and invoice records — for the period required by tax and accounting law (generally up to 8 years)</li>
            <li>Published reviews — until you ask us to remove them or your account is deleted</li>
            <li>Enquiries — for as long as needed to serve you; newsletter details until you unsubscribe</li>
          </ul>
        ),
      },
      {
        id: "rights",
        title: "Your rights",
        body: (
          <>
            <p>Under the DPDP Act, you have the right to:</p>
            <ul>
              <li>obtain a summary of the personal data we hold about you and how we process it</li>
              <li>have inaccurate or incomplete data corrected, completed or updated</li>
              <li>have your personal data erased — including deleting your account — unless we must keep it by law</li>
              <li>withdraw your consent at any time (this does not affect processing that took place before you withdrew it)</li>
              <li>nominate another person to exercise your rights in the event of your death or incapacity</li>
              <li>have your grievances addressed</li>
            </ul>
            <p>
              To exercise any of these rights, contact <ContactLine s={s} />. We may need to verify your identity first. We respond within the time
              required by law.
            </p>
          </>
        ),
      },
      {
        id: "grievance",
        title: "Grievance redressal",
        body: (
          <>
            <p>
              If you have a concern about how we handle your personal data, please write to our Grievance Officer
              {s.supportEmail ? (
                <>
                  {" "}at <a href={`mailto:${s.supportEmail}`}>{s.supportEmail}</a> with "Privacy grievance" in the subject line
                </>
              ) : (
                <> through our <Link to="/contact">Contact Us</Link> page</>
              )}
              . We will acknowledge your grievance promptly and resolve it within the time required by law. If you are not satisfied with our response,
              you may contact the Data Protection Board of India.
            </p>
          </>
        ),
      },
      {
        id: "security",
        title: "Security",
        body: (
          <p>
            We use reasonable technical and organisational safeguards to protect your personal data, including encrypted connections, hashed passwords
            and restricted staff access. No system is completely secure; if a personal data breach occurs, we will notify you and the authorities as the
            law requires.
          </p>
        ),
      },
      {
        id: "children",
        title: "Children",
        body: (
          <p>
            Our website is intended for adults. You must be 18 or older to create an account or place an order. We do not knowingly collect personal data
            from children; if you believe a child has given us personal data, please contact us and we will delete it.
          </p>
        ),
      },
      {
        id: "changes",
        title: "Changes to this policy",
        body: (
          <p>
            We may update this policy as our services change. The "Last updated" date at the top shows when it last changed. If we make significant
            changes, we will tell you on the website or by email before they take effect.
          </p>
        ),
      },
    ],
  },
  terms: {
    title: "Terms & Conditions",
    updated: "23 December 2026",
    description: "The terms that apply when you use the DIVELORA website.",
    intro: () => <p>By using this website you agree to these terms. Please read them carefully.</p>,
    sections: (s) => [
      {
        id: "about",
        title: "About us",
        body: <p>This website is operated by {s.legalName || "DIVELORA"}{s.businessAddress ? `, ${s.businessAddress}` : ""}.</p>,
      },
      {
        id: "account",
        title: "Your account",
        body: (
          <p>
            You need a DIVELORA account to browse and shop. You must be 18 or older and give accurate details. Keep your sign-in details confidential —
            you are responsible for activity on your account. We may suspend accounts used fraudulently or in breach of these terms. How we handle your
            data is explained in our <Link to="/policies/privacy">Privacy Policy</Link>.
          </p>
        ),
      },
      {
        id: "products",
        title: "Products and prices",
        body: (
          <p>
            We make every effort to show our products accurately. Colours may appear slightly different depending on your screen, and as many pieces are
            crafted by hand, small variations in leather grain and finish are part of their character. Prices are in Indian Rupees and include applicable
            taxes unless stated otherwise. We may change prices and availability at any time; the price that applies is the one confirmed when your order
            is accepted.
          </p>
        ),
      },
      {
        id: "orders",
        title: "Orders",
        body: (
          <p>
            An order is accepted only when we confirm it to you. We may decline or cancel an order — for example, if an item is unavailable or a pricing
            error has occurred — in which case any payment made is refunded in full.
          </p>
        ),
      },
      {
        id: "promotions",
        title: "Promotions and promo codes",
        body: (
          <p>
            Promo codes and offers (including scratch-card codes) are personal to your account, subject to the conditions shown with the offer, cannot be
            exchanged for cash and may not be combined unless stated. We may withdraw an offer or cancel a discount obtained through misuse or error.
          </p>
        ),
      },
      {
        id: "reviews",
        title: "Reviews",
        body: (
          <p>
            Reviews must be your own honest opinion of a product you have used, and must not be unlawful, offensive or promotional. We moderate reviews
            before publishing and may decline or remove any review. By submitting a review you allow us to display it on our website with your first name
            and last initial.
          </p>
        ),
      },
      {
        id: "assistant",
        title: "Shopping assistant",
        body: (
          <p>
            Lora, our AI shopping assistant, is provided to help you, but its answers may occasionally be incomplete or inaccurate. Prices, availability
            and order details confirmed at checkout or by our Client Services team prevail over anything said in the chat.
          </p>
        ),
      },
      {
        id: "returns",
        title: "Returns",
        body: (
          <p>
            Returns and exchanges are governed by our <Link to="/policies/returns">Returns &amp; Exchanges</Link> policy.
          </p>
        ),
      },
      {
        id: "ip",
        title: "Intellectual property",
        body: (
          <p>
            All content on this site — including the DIVELORA name and logo, product designs, photographs and text — belongs to us or our licensors and
            may not be copied or used without our written permission.
          </p>
        ),
      },
      {
        id: "use",
        title: "Use of the website",
        body: <p>You agree not to misuse the site, attempt to gain unauthorised access to it, or submit false or unlawful information through its forms.</p>,
      },
      {
        id: "liability",
        title: "Liability",
        body: (
          <p>
            To the extent permitted by law, we are not liable for indirect or consequential losses arising from use of the website. Nothing in these terms
            limits rights you have as a consumer under Indian law.
          </p>
        ),
      },
      {
        id: "law",
        title: "Governing law",
        body: (
          <p>
            These terms are governed by the laws of India, and disputes are subject to the jurisdiction of the courts where our registered office is
            located.
          </p>
        ),
      },
      {
        id: "contact",
        title: "Contact",
        body: (
          <>
            <p>
              Questions about these terms? Contact <ContactLine s={s} />.
            </p>
            <BusinessBlock s={s} />
          </>
        ),
      },
    ],
  },
  care: {
    title: "Care Guide",
    description: "How to care for your DIVELORA leather handbag so it lasts for years.",
    body: (s) => (
      <>
        <p>Fine leather improves with age when it's looked after. A few simple habits keep your DIVELORA piece beautiful for years.</p>
        <h2>Everyday care</h2>
        <ul>
          <li>Wipe gently with a soft, dry, lint-free cloth to remove dust.</li>
          <li>Keep away from direct sunlight and heat, which can fade and dry the leather.</li>
          <li>Avoid contact with perfume, lotions, hand sanitiser and make-up.</li>
          <li>Don't overfill your bag — it keeps its shape best with everyday essentials.</li>
        </ul>
        <h2>Rain and spills</h2>
        <p>If your bag gets wet, blot it gently with a dry cloth and let it dry naturally at room temperature, away from heaters and hair-dryers. For spills, blot immediately — never rub.</p>
        <h2>Storage</h2>
        <ul>
          <li>Store in the dust bag provided, in a cool, dry, ventilated place.</li>
          <li>Stuff with acid-free tissue to keep the shape; remove straps and store them flat.</li>
          <li>Avoid plastic covers, which trap moisture; during the monsoon, add a silica gel sachet.</li>
        </ul>
        <h2>Repairs</h2>
        <p>For conditioning, repairs or advice on a particular piece, contact <ContactLine s={s} />.</p>
      </>
    ),
  },
  faq: {
    title: "Frequently Asked Questions",
    description: "Answers to common questions about DIVELORA handbags, ordering, delivery and care.",
    // Questions are edited in Admin → Website → FAQ.
    body: (s) => (
      <>
        {(siteContent("faq")?.items || []).map((item, i) => (
          <div key={i} className="policy__faq">
            <h2>{item.q}</h2>
            {item.a.split(/\n\s*\n/).map((para, j) => (
              <p key={j}>{para}</p>
            ))}
          </div>
        ))}
        <p className="policy__faq-more">
          Still have a question? Contact <ContactLine s={s} />.
        </p>
      </>
    ),
  },
};

function prefersReducedMotion() {
  return typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
}

function scrollToId(id, behavior) {
  const el = document.getElementById(id);
  if (!el) return false;
  el.scrollIntoView({ behavior: behavior || (prefersReducedMotion() ? "auto" : "smooth"), block: "start" });
  return true;
}

// Long-form legal page: sticky numbered contents (scroll-spy) + sections.
function LongForm({ page, s }) {
  const location = useLocation();
  const sections = page.sections(s);
  const ids = sections.map((sec) => sec.id).join(",");
  const [active, setActive] = useState(sections[0]?.id);
  const [tocOpen, setTocOpen] = useState(false);

  // Scroll-spy: highlight the section nearest the top of the viewport.
  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") return undefined;
    const els = ids.split(",").map((id) => document.getElementById(id)).filter(Boolean);
    const visible = new Map();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) visible.set(e.target.id, e.boundingClientRect.top);
          else visible.delete(e.target.id);
        }
        if (visible.size) {
          const order = ids.split(",");
          const first = order.find((id) => visible.has(id));
          if (first) setActive(first);
        }
      },
      { rootMargin: "-140px 0px -55% 0px", threshold: 0 },
    );
    els.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [ids]);

  // Deep links such as /policies/privacy#cookies.
  useEffect(() => {
    const id = decodeURIComponent(location.hash.replace(/^#/, ""));
    if (!id) return undefined;
    const t = setTimeout(() => {
      if (scrollToId(id, "auto")) setActive(id);
    }, 60);
    return () => clearTimeout(t);
  }, [location.hash, location.pathname]);

  function go(e, id) {
    e.preventDefault();
    setTocOpen(false);
    if (scrollToId(id)) {
      setActive(id);
      window.history.replaceState(window.history.state, "", `#${id}`);
      // Move keyboard focus to the section for screen-reader users.
      document.getElementById(id)?.focus({ preventScroll: true });
    }
  }

  function toTop(e) {
    e.preventDefault();
    window.scrollTo({ top: 0, behavior: prefersReducedMotion() ? "auto" : "smooth" });
    window.history.replaceState(window.history.state, "", location.pathname + location.search);
  }

  const activeIndex = Math.max(0, sections.findIndex((sec) => sec.id === active));

  const list = (
    <ol className="legal__toc-list">
      {sections.map((sec, i) => (
        <li key={sec.id}>
          <a
            href={`#${sec.id}`}
            className={active === sec.id ? "is-active" : undefined}
            aria-current={active === sec.id ? "location" : undefined}
            onClick={(e) => go(e, sec.id)}
          >
            <span className="legal__toc-num">{String(i + 1).padStart(2, "0")}</span>
            <span>{sec.title}</span>
          </a>
        </li>
      ))}
    </ol>
  );

  return (
    <div className="legal">
      <aside className="legal__aside">
        <nav className="legal__toc" aria-label="Contents">
          <p className="legal__toc-title">Contents</p>
          {list}
        </nav>
        <div className={`legal__toc-mobile${tocOpen ? " is-open" : ""}`}>
          <button type="button" className="legal__toc-toggle" aria-expanded={tocOpen} aria-controls="legal-toc-mobile" onClick={() => setTocOpen((o) => !o)}>
            <span>
              Contents
              <span className="legal__toc-current">
                {" "}
                · {String(activeIndex + 1).padStart(2, "0")} {sections[activeIndex]?.title}
              </span>
            </span>
            <span className="legal__toc-chevron" aria-hidden="true" />
          </button>
          <nav id="legal-toc-mobile" className="legal__toc-panel" aria-label="Contents" hidden={!tocOpen}>
            {list}
          </nav>
        </div>
      </aside>
      <div className="legal__content policy__body">
        {page.intro && <div className="legal__intro">{page.intro(s)}</div>}
        {sections.map((sec, i) => (
          <section key={sec.id} id={sec.id} className="legal__section" tabIndex={-1} aria-labelledby={`${sec.id}-h`}>
            <h2 id={`${sec.id}-h`}>
              <span className="legal__num">{String(i + 1).padStart(2, "0")}</span>
              {sec.title}
            </h2>
            {sec.body}
          </section>
        ))}
        <a href="#top" className="legal__top" onClick={toTop}>
          Back to top <span aria-hidden="true">↑</span>
        </a>
      </div>
    </div>
  );
}

// Routed as /policies/:slug, and /faq (which passes slug="faq").
export default function Policy({ slug: fixedSlug }) {
  const params = useParams();
  const slug = fixedSlug || params.slug;
  const page = PAGES[slug];
  if (!page) return <NotFound />;
  const s = siteSettings();
  const longForm = Boolean(page.sections);

  return (
    <article id="top" className={`policy container${longForm ? " policy--long" : ""}`}>
      <Seo title={page.title} description={page.description} />
      <header className="policy__header">
        <h1>{page.title}</h1>
        {slug !== "faq" && slug !== "care" && <p className="policy__updated">Last updated {page.updated || UPDATED}</p>}
      </header>
      {longForm ? <LongForm key={slug} page={page} s={s} /> : <div className="policy__body">{page.body(s)}</div>}
      <nav className="policy__more" aria-label="More help">
        {Object.entries(PAGES)
          .filter(([k]) => k !== slug)
          .map(([k, p]) => (
            <Link key={k} to={k === "faq" ? "/faq" : `/policies/${k}`}>
              {p.title}
            </Link>
          ))}
        <Link to="/contact">Contact Us</Link>
      </nav>
    </article>
  );
}

// International delivery zones (Admin → Markets), in the shopper's currency.
function InternationalShipping() {
  const zones = siteConfig().markets?.zones || [];
  if (!zones.length) return null;
  const { currency } = getMarket();
  const fmt = (inr) => formatPrice(localAmount(inr, currency), currency);
  return (
    <>
      <h2>International delivery</h2>
      <ul>
        {zones.map((z) => (
          <li key={z.name}>
            <strong>{z.name}</strong>
            {z.countries.includes("*") ? " (all other countries)" : ` (${z.countries.map(countryName).join(", ")})`}:{" "}
            {Number(z.rate) ? fmt(z.rate) : "complimentary"}
            {z.freeAbove != null && Number(z.rate) ? `, complimentary on orders above ${fmt(z.freeAbove)}` : ""}
            {z.estimate ? `. Usually ${z.estimate} after dispatch.` : "."}
          </li>
        ))}
      </ul>
      <p>
        International orders are shipped duties unpaid (DDU): import duties, taxes and customs fees charged by your country are not included in our prices and are
        collected by the courier or customs on delivery. Orders shipped outside India carry no Indian GST. Cash on Delivery is available in India only.
      </p>
    </>
  );
}
