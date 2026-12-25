# DIVELORA — E-Commerce Roadmap & Checklist

The plan for turning the DIVELORA catalogue into a full, high-performing online store for India.
Each phase can ship on its own. Tick items as they're done and add a dated entry to `development.md`.

Legend: `[x]` done · `[ ]` to do · **(needs Divelora)** = waiting on a business decision or content.

---

## Phase 1 — Launch-Ready Foundation
Goal: a secure, trustworthy catalogue that captures every interested customer, ready to go live.

**Lead capture (nothing gets lost)**
- [x] Save newsletter sign-ups to the database (the footer form currently discards them)
- [x] Contact Us page with a working form
- [x] "Enquire about this bag" form on every product page, recording which bag
- [x] WhatsApp chat button (site-wide and per product) — appears once the number is entered in Admin → Store settings **(needs Divelora: WhatsApp number)**
- [x] Spam protection on all public forms (rate limits + hidden honeypot field)

**Security hardening**
- [x] Security headers (helmet)
- [x] CORS limited to the site's own domain
- [x] Rate-limit admin login (stop password guessing)
- [x] Request size limits on public endpoints

**India-ready catalogue**
- [ ] Prices in ₹ with Indian number format (₹1,25,000) — *formatting + INR default done; existing 23 products still stored in USD until real prices are entered*
- [ ] Replace sample product names / style codes with DIVELORA's own **(needs Divelora: real product list + INR prices)**
- [ ] Replace the placeholder brand story ("Founded in Milan in 1913", "Made in Italy", "Italian ateliers") with DIVELORA's real story — these claims must be true before launch **(needs Divelora)**
- [ ] Remaining product photography (15 of 23 missing) **(needs Divelora)**

**Trust & legal pages**
- [x] Privacy Policy, Terms & Conditions, Shipping, Returns & Exchanges, Care Guide, FAQ pages — filled from Store settings **(needs Divelora: enter policy values + business details; have a lawyer review the wording)**
- [x] Wire up every footer link and social icon (icons show for accounts set in Store settings)

**Performance & SEO**
- [x] Automatic image optimisation on upload: WebP + several sizes, served with `srcset`
- [x] Product structured data (JSON-LD) so Google shows price & availability
- [x] Server-rendered page titles, descriptions, social previews, canonical URLs and structured data for every page (full pre-rendering of page content not done — Google renders the JS)
- [x] Google Analytics 4 with a cookie-consent banner — starts once the GA ID is entered in Store settings

**Go live**
- [x] Production config: one server serves site + admin + API, security headers (CSP), safety checks, graceful shutdown — see DEPLOYMENT.md
- [x] Cloud storage option for uploads (S3 / Cloudflare R2) — switch on with `STORAGE_DRIVER=s3` **(needs a bucket)**
- [ ] Hosting, domain, HTTPS **(needs Divelora: domain name)**
- [x] Backup command (`npm run backup --prefix server`) + dedicated-database plan in DEPLOYMENT.md (move itself not done)
- [x] Error logging (server + customers' browsers) and a health check for uptime monitors (Sentry not added)

---

## Phase 2 — Built-in CRM (Admin)
Goal: the team can follow up every lead and see every customer in one place.

*Built 2026-12-05 — see the development log. Next for the CRM: WhatsApp Business API messaging and email campaigns (Phase 5), and linking customers' orders once Phases 3–4 exist.*

- [x] Staff accounts in the database (multiple logins, roles: Owner / Manager / Sales) — replaces the single env-file admin
- [x] Leads & contacts list with search, filters and source (newsletter / contact / enquiry / WhatsApp)
- [x] Sales pipeline board: New → Contacted → Interested → Converted → Lost
- [x] Notes, call log and follow-up reminders ("due today" list)
- [x] Tags (VIP, Wedding season, Interested in Totes …)
- [x] One-click WhatsApp / call / email from a contact
- [x] Assign leads to a staff member
- [x] CSV / Excel export
- [x] CRM dashboard: new leads, conversion rate, most-enquired bags
- [x] WhatsApp message templates (one-click, logged on the timeline)
- [x] Find & merge duplicate contacts
- [x] Bulk actions, saved views, snooze follow-ups
- [x] Email alerts for new leads + morning summary (code ready) **(needs Divelora: SMTP email account to switch on)**

---

## Phase 3 — Customer Accounts & Shopping Basics
Goal: customers can sign in, save favourites and build a bag.

- [x] Switch to versioned database migrations (`server/src/db/migrations`, `npm run migrate --prefix server [-- status]`)
- [x] Customer sign-up / login: email + password (with reset), mobile OTP, Google **(needs Divelora: MSG91 account for live SMS; Google client ID for Google sign-in)**
- [x] Customer profile and saved delivery addresses
- [x] Wishlist (works for guests, merges on login)
- [x] Shopping bag / cart (persists across devices once logged in) + "Request this order" to the CRM until checkout exists
- [x] Product variants (colour / size) with their own SKU, stock, price and photos
- [x] Stock tracking: "Only 2 left", "Sold out", "Notify me when back" (emails on restock; phone requests become CRM follow-ups)
- [x] Customers automatically appear in the CRM (account, wishlist, bag and addresses on their contact page)

---

## Website Management (Admin → Website)
Goal: the team changes what customers see without a developer.

- [x] Page editor for Home and About: add, edit, reorder, hide, duplicate and delete sections (hero, category tiles, product showcase, image + text, text block, pillars, quote)
- [x] Shop page banner and introduction
- [x] Google title and description per page (also used for WhatsApp link previews)
- [x] Announcement bar above the header
- [x] FAQ editor
- [x] Image library (uploads optimised to WebP automatically) and an image picker in every image field
- [x] Version history with restore, and "reset to original"
- [ ] Editable header menu and footer links
- [ ] Editable policy pages (currently filled from Store settings; legal wording stays in code until reviewed)
- [ ] Draft preview before publishing

---

## Phase 4 — Checkout, Payments & Orders
Goal: DIVELORA sells online across India.

- [x] Checkout flow: address → delivery check → payment → confirmation (sign-in required; INR products only)
- [x] Razorpay: UPI, cards, net banking, wallets; signature-verified callback + webhooks; refunds **(needs Divelora: Razorpay account to go live — tested with a development-only test gateway)**
- [x] Cash on Delivery with an order-value limit (OTP confirmation for COD not added)
- [x] Orders with status timeline (placed → confirmed → packed → shipped → delivered), stock reserved at order, unpaid orders released after 30 min
- [x] GST invoices (PDF): prices incl. GST, CGST+SGST / IGST by place of supply, sequential per financial year **(needs Divelora: GSTIN, rate & HSN confirmed by accountant)**
- [x] Shipping: Shiprocket booking, AWB, pickup, label, tracking webhook, PIN serviceability & ETA; manual courier entry as fallback **(needs Divelora: Shiprocket account — not yet verified against a real account)**
- [x] Order emails: confirmation, shipped, delivered, cancelled/refund; team alert for new orders (SMS / WhatsApp updates not added)
- [x] My Orders page with progress tracker, tracking link, invoice download, cancel, pay-now
- [x] Returns and refunds (customer request → approve → receive/restock → refund); exchanges handled as return + new order
- [x] Admin: orders, returns queue, sales & stock cards on the dashboard, orders on CRM contacts
- [x] Basic coupons (percentage / flat / first order) — plus the automatic bag offer and scratch-card codes (2026-12-23)

---

## Phase 5 — Growth & Conversion
Goal: more sales and more repeat customers.

- [ ] Filters (price, colour, material, size) and sorting (new, popular, price)
- [x] Ratings & reviews: star summary, reviews panel, moderation, Verified buyer mark (2026-12-23; customer photos not added; any signed-in customer may review)
- [ ] Coupons, offers and gift cards (advanced)
- [x] "You may also like" and "Complete the look" in the bag (2026-12-23; "Recently viewed" not added)
- [ ] Image zoom and product videos on product pages
- [ ] Abandoned-cart reminders (email / WhatsApp)
- [ ] Newsletter campaigns sent from the admin
- [ ] Meta Pixel + Conversions API, GA4 e-commerce events, Google Merchant Center feed
- [ ] CRM linked to orders: lifetime value, customer segments

---

## Phase 6 — World-Class Experience & Scale
Goal: a shopping experience on par with India's leading fashion platforms.

- [ ] Installable app (PWA) with push notifications
- [ ] Smart search: as-you-type suggestions, typo tolerance
- [ ] Personalised home page and recommendations
- [ ] Loyalty points and referral rewards
- [ ] EMI / Buy-Now-Pay-Later
- [ ] Multi-warehouse stock
- [ ] Automated tests + CI, performance budgets (Core Web Vitals), load testing
