# Divalora — Development Log

Premium, handbags-only e-commerce site in the visual and functional language of prada.com. No cart or
checkout on the customer-facing side — this is a browse + search catalog backed by a real database,
managed through an internal admin dashboard. Full plan lives at the roadmap below; each phase gets a
dated log entry here once it's done and verified.

## ▶ Resume here (updated 2026-08-09)

**Everything is done through Phase 6, plus five pieces of follow-on work** (admin auth, logo typography,
real product photos, favicon, banner management — see the checklist below). **Only Phase 7 (Deployment
Readiness) is left.** The site is fully functional locally; nothing is deployed anywhere yet.

**To pick this back up:**
```
npm run dev   # from the project root — client :5173, server :4001
```
`server/.env` already has working RDS credentials, JWT secret, and admin credentials — nothing to
reconfigure to keep developing locally.

- **Admin panel**: `http://localhost:5173/admin` — see "Admin Authentication" below for how login works;
  the plaintext password was shared with you in chat when generated, not stored anywhere in this repo or
  file. If it's lost, generate a new one and re-hash it into `ADMIN_PASSWORD_HASH`.
- **Catalog**: 23 products; 8 have real photography (Totes, Top Handle, one Shoulder Bag, one Clutch —
  see "Real Product Photography" below for exactly which). The other 15, and the Crossbody/Mini
  Bag/Travel categories entirely, still show the intentional placeholder graphic.
- **Hero banners**: every Hero (Home, Handbags, About) is now managed through `/admin` → Banners
  instead of hardcoded — see "Banner Management System" below. Home has a video banner. Handbags and About
  have no uploaded media, so they show the `mediaUrl` from their page's `BannerCarousel` fallback;
  uploading media through `/admin` overrides it.
- **Site imagery**: category tiles, editorial panels and hero fallbacks use `/public/editorial/`, copies of
  the `Products/` photos kept separate from `/public/products/` so deleting a product can't break them.

**What's actually left:**
1. **Phase 7 — Deployment Readiness** (not started — the only unchecked roadmap item): production
   env config, **CORS lockdown** (currently wide open, fine for localhost-only dev), a secrets review,
   updating `SITE_URL` off `localhost` once a real domain exists, hosting + actual deploy.
2. **Content, not code**: more product photography and hero banner images/video whenever they exist —
   drop product files into `/public/products/<slug>/` or upload through `/admin`; banner media uploads
   through `/admin` → Banners → edit → Media. No code changes needed for either.
3. **Optional**: `logo.jpeg` (the real gold-foil brand mark) isn't used as the nav/footer logo itself —
   it has a solid cream background that would look wrong on white/black without a transparent export.
   Only its flourish emblem became the favicon; the wordmark still renders via the Bodoni Moda font.

> **Dec 2026 — e-commerce roadmap:** the next stage of work (accounts, cart, payments, CRM …) is
> planned and tracked in [`ROADMAP.md`](ROADMAP.md). Log entries below continue to record what was built.

## Roadmap

- [x] **Phase 0** — Foundation & Backend Bootstrap
- [x] **Phase 1** — Prada-Inspired Design System
- [x] **Phase 2** — Handbags Catalog Data Layer
- [x] **Phase 3** — Admin Dashboard
- [x] **Phase 4** — Storefront Core Pages (PLP + PDP)
- [x] **Phase 5** — Search Experience
- [x] **Phase 6** — Polish, Responsiveness, Performance, SEO
- [ ] **Phase 7** — Deployment Readiness

**Additional work done outside the numbered phases** (each has its own dated log entry below):
- [x] Admin Authentication — real login, no longer the open-by-design gap Phase 3 shipped with
- [x] Logo Typography — Bodoni Moda wordmark
- [x] Real Product Photography — 8 of 23 products
- [x] Favicon — cropped from the real logo file
- [x] Banner Management System — admin-managed hero carousels (image + video) for Home/Handbags/About

> **Phase 3 was inserted after Phase 2** (customer originally scoped "no accounts," but a code-only
> seed-script workflow for catalog management wasn't going to be usable day-to-day — see the Phase 3 log
> below). Phases that were previously numbered 3–6 are now 4–7.
>
> ✅ **Former standing security note, now resolved**: Phase 3 originally shipped the admin dashboard with
> no authentication (an explicit, informed decision to move faster). Real auth was added immediately
> after — see the "Admin Authentication" log entry below. `/api/admin/*` and `/admin` now require a
> valid login.

---

## Phase 0 — Foundation & Backend Bootstrap (2026-08-08)

### What was built
- New `server/` directory: a standalone Express + Sequelize (mysql2 dialect) API, separate
  `package.json` from the client.
- `server/src/config/env.js` — loads and validates required env vars.
- `server/src/db/sequelize.js` — Sequelize connection instance.
- `server/src/models/Product.js` — first data model, maps to table `Divalora_products` (prefixed to
  stay clearly separated from the existing `lms_management` database's other tables).
- `server/src/db/migrate.js` — connects to the DB and syncs the `Product` model, creating/altering
  `Divalora_products`. Run with `npm run migrate --prefix server`.
- `server/src/routes/health.js` + `server/src/app.js` + `server/src/index.js` — Express app with
  `GET /api/health` (checks live DB connectivity) and JSON 404 fallback.
- Root `vite.config.js` — dev server now proxies `/api/*` to `http://localhost:4001`.
- Root `package.json` — `npm run dev` now runs client (Vite) and server (`node --watch`) together via
  `concurrently`; `dev:client` / `dev:server` remain available individually.
- `server/.env` (gitignored, not committed) holds the real RDS credentials. `server/.env.example`
  documents the required shape with no real values. `.gitignore` updated to exclude `server/.env` and
  `server/node_modules`.

### Key decisions
- **Database**: your existing AWS RDS MySQL instance (`lms-backend...`, db `lms_management`), reused
  with all new tables prefixed `Divalora_`. Confirmed with you before wiring in real credentials.
- **Migrations**: using `Product.sync({ alter: true })` rather than full `sequelize-cli` migration
  files — this is a single-table catalog right now, so a model-driven sync keeps things simple. If the
  schema grows complex enough to need versioned up/down migrations later, swap this out then.
- **Monorepo shape**: `server/` sits alongside the existing `src/` as a sibling, not nested inside it —
  the client's file layout is untouched.

### How to run / verify
```
npm install               # root — installs concurrently
npm install --prefix server
npm run migrate --prefix server   # creates/updates Divalora_products on the real RDS DB
npm run dev                       # runs client (http://localhost:5173) + server (http://localhost:4001) together
```
Verified: `GET http://localhost:5173/api/health` → `{"status":"ok","database":"lms_management"}`,
proxied through Vite to the Express server, which itself confirmed a live connection to the RDS
instance and created the `Divalora_products` table.

### Note on the icons in the current Navbar
`src/components/Navbar.jsx` still has Account/Bag icons from the original skeleton — these are
non-functional and out of scope (no accounts/cart in this build) and will be removed in Phase 1 rather
than left as dead UI.

### What's next
Phase 1: replace the gold/cream DIVELORA palette with a monochrome, Prada-inspired design system, and
rebuild the Navbar into a mega-menu + working search-only header.

---

## Phase 1 — Prada-Inspired Design System (2026-08-08)

### What was built
- **Monochrome token rewrite** (`src/index.css`): the entire gold/cream palette is now driven by the
  same CSS custom properties, redefined to black/white/ivory (`--gold` → `#000`, `--cream`/`--paper` →
  `#fff`, `--ink`/`--charcoal` → near-black, `--line` → a neutral hairline). Because every component
  already consumed these tokens instead of hardcoded colors, this one change cascaded the whole site to
  monochrome — `Hero.css`, `CollectionGrid.css`, `EditorialSplit.css`, `About.css` needed no edits.
- **Typography**: `--font-serif` now resolves to the same Jost sans stack as `--font-sans`, so every
  headline (and the logo wordmark) renders in tracked-out uppercase sans instead of a serif — closer to
  Prada's type language. Dropped the now-unused Cormorant Garamond Google Fonts import.
- **Logo** (`Logo.jsx`/`Logo.css`): removed the decorative floral flourish SVG; the wordmark is now a
  clean tracked "DIVELORA" with a single thin rule underneath.
- **Navbar** (`Navbar.jsx`/`Navbar.css`, new `SearchOverlay.jsx`/`.css`): rebuilt into a 3-link header
  (New Arrivals / Handbags / Maison) with a **mega-menu** flyout under "Handbags" listing all seven
  handbag categories, a **sticky header that hides on scroll-down and reappears on scroll-up**, and a
  **search-only icon** — the old non-functional Account/Bag icons were removed rather than left as dead
  UI. Search opens a full-screen overlay (autofocus input, Escape/backdrop-independent close button);
  the input is intentionally inert right now with a visible "coming soon" hint — it gets wired to
  `/api/search` in Phase 4, not before.
- **Footer**: fixed two hardcoded gold `rgba()` values (`footer__divider`, `footer__copy`) and the
  newsletter input's border color that weren't driven by tokens and would otherwise have stayed gold-tinted
  or gone invisible against the new dark background.
- **ImagePanel** tone gradients (`gold`/`charcoal`/`cream`/`ink`/`line`) rewritten from warm gold/cream
  hex values to grayscale, keeping the same tone prop names so no caller (`Hero`, `CollectionGrid`,
  `products.js`) needed changes.
- **Copy**: `Home.jsx` hero/category grid now leads with handbag categories (Totes, Shoulder Bags, Top
  Handle) instead of Women/Men/Bags; `About.jsx`'s intro paragraph dropped the "ready-to-wear ... for men
  and women" framing in favor of handbags/leather goods only.
- Nav links to `/women` and `/men` were removed from the header (unlinked, not deleted) — the route
  files and their apparel copy still exist for now and will be formally retired in Phase 3 when routing
  is restructured around `/handbags`.

### Key decisions
- **Minimal-diff palette swap**: rather than touching every component's CSS, redefined the existing
  design tokens in `:root` and let the cascade do the work — much lower risk than a file-by-file rewrite,
  and it surfaced the few spots (Footer, ImagePanel) using hardcoded colors instead of tokens.
- **All handbag category links currently point to `/bags-and-accessories`** (the only real handbags route
  that exists yet). This is why "New Arrivals" and "Handbags" both show as active on that page right now
  — expected, and resolves itself in Phase 3 once each category gets its own `/handbags/:category` route.
- **Search overlay is chrome-only this phase** — visually complete, functionally inert with an honest
  "coming soon" label, rather than either faking results or silently doing nothing.

### How to verify
```
npm run dev   # http://localhost:5173
```
Verified via a headless-Chromium pass (Playwright): homepage, mega-menu open state, search overlay open
state, About page, Bags & Accessories listing, and a 390px mobile viewport (including the mobile menu
drawer) all render with no layout overflow and no browser console errors.

### What's next
Phase 2: seed the real handbags catalog into `Divalora_products` and switch the frontend from
`src/data/products.js` to the live API.

---

## Phase 2 — Handbags Catalog Data Layer (2026-08-08)

### What was built
- **API routes**: `GET /api/products` (filter by `category`, `sort` = `newest`/`price_asc`/`price_desc`,
  paginated via `page`/`limit`), `GET /api/products/:idOrSlug` (matches by `slug` OR `style_code` —
  this is the "unique ID search shows the full product page" lookup), `GET /api/categories` (all seven
  categories with live counts). Added `server/src/utils/asyncHandler.js` + a global Express error
  handler so any thrown/rejected error in a route returns a clean 500 instead of crashing the process.
- **Seed data** (`server/src/seeders/products.data.js` + `seedProducts.js`): 23 handbags across all
  seven categories (Tote, Shoulder Bag, Top Handle, Crossbody, Mini Bag, Clutch, Travel) with real-feeling
  style codes, prices, materials, dimensions, descriptions and detail bullets. The seeder upserts on
  `style_code`, so it's safe to re-run. Run with `npm run seed --prefix server`.
- **Image convention documented and implemented**: `server/src/models/Product.js`'s `images` column
  holds filenames only (e.g. `["1.jpg", "2.jpg"]`); the frontend's new `productImageUrl()` helper
  (`src/lib/api.js`) resolves them against **`/public/products/<slug>/<filename>`**. Drop real
  photography there per product slug (e.g. `public/products/galleria-top-handle/1.jpg`) and it will
  slot in automatically once Phase 3 wires actual `<img>` rendering into the product grid/gallery —
  right now the listing still shows the `ImagePanel` placeholder graphic regardless, since the grid
  itself gets rebuilt in Phase 3.
- **Frontend API layer**: new `src/lib/api.js` (`getProducts`, `getProduct`, `getCategories`,
  `productImageUrl`) and `src/lib/format.js` (`formatPrice`, currency-aware).
- **`Bags.jsx` now fetches live data** from `GET /api/products` instead of the mock file, with
  loading and error states. `ProductGrid.jsx` was updated to consume the API's shape directly
  (formats `price`+`currency`, assigns placeholder tones round-robin since "tone" was never real
  product data, uses `isNew` to label the New Season tag).
- **Retired `src/data/products.js`** entirely, and deleted `src/pages/Women.jsx` / `Men.jsx` along
  with their `/women` `/men` routes in `App.jsx` — both were already unlinked from the nav since
  Phase 1, contradicted the handbags-only positioning, and were the only remaining consumers of the
  mock data file, so removing them was a prerequisite for actually retiring it cleanly. This is a small
  piece of Phase 3's planned route cleanup pulled forward out of necessity, not a scope change.

### Key decisions
- **23-item seed catalog**, evenly spread across categories, gives the listing/search/PDP phases enough
  real variety to build and test against without hand-waving placeholder counts.
- **Images are optional per product** — most seed items have `images: []` deliberately, to prove the
  "missing photo" fallback path stays graceful once Phase 3 builds real `<img>` rendering, rather than
  assuming every product will have a photo by then.

### How to verify
```
npm run migrate --prefix server   # if not already run
npm run seed --prefix server      # seeds/updates 23 products in Divalora_products
npm run dev                       # client :5173, server :4001
```
Verified: `curl /api/categories` returns all 7 categories with correct counts; `curl /api/products?category=Tote`
returns 3 items; `curl /api/products/galleria-top-handle` and `curl /api/products/1BA144-G8V6` both
resolve to the same product; unknown category → 400, unknown product → 404. Headless-browser pass:
`/bags-and-accessories` renders all 23 live products with correct names/prices, `/women` now correctly
falls through to the 404 page, zero console errors.

### What's next
Phase 3 (inserted after this phase — see roadmap note above): build an internal admin dashboard so the
catalog can be managed without editing code. Phase 4 (originally "Phase 3"): restructure routing around
`/handbags` and `/handbags/:category`, build the real product listing page (filters, sort, hover
image-swap, actual product photography rendering) and the product detail page (gallery, style code,
details accordion, related products), and rebuild the homepage on live featured-product data.

---

## Phase 3 — Admin Dashboard (2026-08-08)

Inserted after Phase 2 at your request — managing the catalog via a code-only seed script wasn't
sustainable day-to-day. See the roadmap note above: this pushed the originally-numbered Phases 3–6 to
4–7.

### What was built
- **`sortOrder` column** added to `Divalora_products` (integer, default 0) to support manual reordering
  in the admin table independent of creation order or price.
- **Admin API** (`server/src/routes/admin.js`, mounted at `/api/admin/*`):
  - `GET /admin/products` — full unfiltered list, ordered by `sortOrder` then `id`
  - `GET /admin/products/:id`, `POST /admin/products`, `PUT /admin/products/:id`
  - `PATCH /admin/products/:id/flags` — quick `isFeatured`/`isNew` toggles
  - `PATCH /admin/products/reorder` — bulk `sortOrder` update, body `{ order: [{id, sortOrder}] }`
  - `DELETE /admin/products/:id` — also removes the product's `/public/products/<slug>/` folder
  - `POST /admin/products/:id/images` (multipart, field `image`) — writes to
    `/public/products/<slug>/<n>.<ext>`, JPEG/PNG/WEBP only, 8MB limit, via `multer` (memory storage,
    file written manually so the destination can depend on the product's slug)
  - `DELETE /admin/products/:id/images/:filename` — removes the file and un-lists it
  - Create validates required fields and rejects duplicate `styleCode`/`slug` (409)
- **Admin frontend** at `/admin` (`src/admin/`): a deliberately plain, utilitarian UI — not the Prada
  design system — so it reads unmistakably as an internal tool, not a customer-facing page.
  - `/admin` — product table: thumbnail, name, style code, category, price, Featured/New toggle
    buttons, ↑/↓ reorder, Edit, Delete (with confirm)
  - `/admin/products/new` and `/admin/products/:id/edit` — shared form component; slug
    auto-suggests from the name (kebab-cased) until manually edited; Details field is one bullet per
    line, converted to/from the DB's JSON array so nobody has to hand-write JSON
  - Image management lives on the edit page: thumbnail grid with per-image remove, file input for
    upload, with the `/public/products/<slug>/` destination shown inline
- **Routing split**: `App.jsx` now branches on `/admin/*` vs everything else, into two separate layout
  trees (`src/admin/AdminApp.jsx` vs the new `src/StorefrontLayout.jsx`, which is the old `App.jsx`
  body moved as-is). This keeps the Navbar/mega-menu/Footer off admin pages entirely, and there's no
  link to `/admin` anywhere in the public nav.

### Key decisions
- **No authentication — explicit, informed tradeoff**, made to move faster during development.
  *(Resolved immediately after this phase — see "Admin Authentication" below.)*
- **Reorder via ↑/↓ buttons, not drag-and-drop.** Gets the same outcome (manual `sortOrder` control)
  without pulling in a drag-and-drop library for what is, so far, a ~23-row table.
- **Details textarea, not a JSON editor.** The DB column is a JSON array, but nobody should have to type
  JSON syntax to edit a bullet list — the form does the array↔newline conversion.

### How to verify
```
npm run migrate --prefix server   # adds sort_order column
npm run dev                       # client :5173, server :4001
```
Then open `http://localhost:5173/admin`. Verified via a full headless-browser pass (Playwright): loaded
the list (23 products), created a new product through the form, uploaded a real image file (confirmed
written to disk under `/public/products/<slug>/` and rendered as a thumbnail), toggled its Featured
flag, moved it up a row, then deleted it — confirmed both the DB row and its image folder were removed.
Zero console errors throughout. Also re-verified via `curl`: validation (400 on missing fields, 409 on
duplicate style code/slug), reorder endpoint, and non-image file upload correctly rejected (400).

### What's next
Admin authentication (below), then Phase 4: restructure routing around `/handbags` and
`/handbags/:category`, build the real product listing page and product detail page, and rebuild the
homepage on live featured-product data.

---

## Admin Authentication (2026-08-08)

Built immediately after Phase 3, at your request — closes the "no auth" gap called out above before
any further phases build on top of the admin dashboard.

### What was built
- **Login**: `POST /api/admin/login` (`server/src/routes/adminAuth.js`) checks username + password
  (bcrypt-compared) against `ADMIN_USERNAME`/`ADMIN_PASSWORD_HASH` in `server/.env`, then signs a JWT
  (`server/src/config/auth.js`: 24h expiry) and sets it as an **httpOnly, SameSite=Lax** cookie
  (`secure` flag auto-enables when `NODE_ENV=production`). httpOnly means client-side JS can never read
  or exfiltrate the token, even via an XSS bug.
- **`requireAdminAuth` middleware** (`server/src/middleware/requireAdminAuth.js`): verifies the cookie's
  JWT, returns 401 if missing/invalid/expired. Applied to the entire `adminRouter` mount in `app.js` —
  every `/api/admin/products*` route now requires a valid session. `POST /admin/login`,
  `POST /admin/logout`, and `GET /admin/me` live in a separate, unprotected router (`/me` guards itself).
- **Frontend**: `AdminApp.jsx` now calls `GET /admin/me` on mount and gates on the result — shows
  `AdminLoginPage.jsx` (new) if unauthenticated, the existing dashboard if authenticated. `AdminLayout.jsx`
  shows "Signed in as {username}" and a working Log out button. All `adminApi.js` requests now send
  `credentials: "include"` so the cookie goes along.
- **Credentials**: username `admin`, with a freshly generated random password (bcrypt hash, cost 12,
  stored in `server/.env`, never committed) — you have the plaintext from earlier in this conversation;
  it is not repeated here. **Also replaced** the old placeholder `JWT_SECRET=supersecretkey` with a
  cryptographically random 48-byte value, since the secret was now actually going to be relied on for
  real security rather than sitting unused.

### Key decisions
- **httpOnly cookie over a JS-readable token** (localStorage/Authorization header) — removes an entire
  class of XSS-token-theft risk for very little extra work.
- **Single hardcoded admin account via env vars, not a users table** — there's one operator, so a users
  table with its own CRUD would be pure overhead. Revisit if multi-user admin access is ever needed.
- **No 401-triggered auto-redirect mid-session yet.** If the 24h token expires while someone's actively
  editing, the next action will surface a generic error rather than bouncing them to the login screen
  automatically. Acceptable for an internal tool at this scale; worth revisiting if it's ever annoying
  in practice.

### How to verify
```
npm run dev   # client :5173, server :4001
```
Verified via `curl`: unauthenticated request to `/api/admin/products` → 401; wrong password → 401;
correct login → 200 + `Set-Cookie`; same cookie on `/api/admin/products` → 200; `/api/admin/me` → 200;
after `/api/admin/logout`, the same cookie → 401 again. Also verified via a full headless-browser pass:
visiting `/admin` while logged out shows the login form (not the product table); wrong password shows an
inline error; correct password logs in and shows all 23 products; a page reload stays logged in (cookie
persists); Log out returns to the login form; a reload after logout stays logged out. Zero unexpected
console errors (the 401s logged during the logged-out `/me` check are expected and handled).

### What's next
Phase 4: restructure routing around `/handbags` and `/handbags/:category`, build the real product
listing page (filters, sort, hover image-swap, actual product photography rendering) and the product
detail page (gallery, style code, details accordion, related products), and rebuild the homepage on
live featured-product data — now manageable through the now-secured `/admin` instead of a seed script.

---

## Phase 4 — Storefront Core Pages (PLP + PDP) (2026-08-08)

### What was built
- **Routing restructure** (`src/StorefrontLayout.jsx`): `/handbags` (all products), `/handbags/:categorySlug`
  (one of the 7 categories), `/product/:slug` (PDP). `/bags-and-accessories` is gone — no redirect was
  added since the site has had no public users yet.
- **Category slug mapping** (`src/lib/categories.js`): single source of truth translating URL slugs
  (`totes`, `shoulder-bags`, ...) to the DB's category strings (`Tote`, `Shoulder Bag`, ...). Used by the
  PLP, the PDP breadcrumb, and the Navbar mega-menu so they can't drift out of sync.
- **`ProductCard`** (`src/components/ProductCard.jsx`, extracted from `ProductGrid`): renders the real
  photo when one loads, a second image on hover if present (pure CSS opacity crossfade, no JS), and now
  **actually falls back to the `ImagePanel` placeholder on image load failure** via `onError` — this was
  the missing piece from Phase 2's "graceful fallback" promise. Found and fixed during this phase's own
  verification: several seed products have image *filenames* on record with no real file behind them
  yet, which was rendering as a broken-image icon instead of the intended placeholder.
- **PLP** (`src/pages/Handbags.jsx`): category tabs (incl. "All"), a sort dropdown (Newest / Price
  asc / desc) reflected in the URL as `?sort=`, and `?new=true` for a dedicated New Arrivals view — all
  shareable/bookmarkable URLs, no client-only state. Unknown category slugs render the real `NotFound`
  page rather than silently showing nothing.
- **PDP** (`src/pages/ProductDetail.jsx`): breadcrumb (Home / Handbags / Category / Product), image
  gallery with a thumbnail rail (only for images that actually loaded — same `onError` tracking pattern
  as `ProductCard`, applied per-thumbnail), price, style code, colorway, and an `Accordion` (new,
  `src/components/Accordion.jsx`) for Details / Composition & Care / Dimensions. A "You May Also Like"
  row fetches up to 4 other products in the same category via the new `excludeSlug` API param. A missing
  product slug renders the real 404 page (verified via the API error now carrying `.status`, not just a
  message — `src/lib/api.js`).
- **Homepage** (`src/pages/Home.jsx`): new "Featured This Season" section pulling live
  `isFeatured` products (curated via `/admin`'s Featured toggle and sort order), replacing what was
  static category-only content. Category tiles now link to real `/handbags/:category` routes.
- **API additions** (`server/src/routes/products.js`): `GET /api/products` now accepts `featured=true`,
  `isNew=true`, and `excludeSlug=`; added a `curated` sort (by the admin-managed `sortOrder`).
- **Navbar**: mega-menu category links and "New Arrivals" now point at real routes instead of all
  funneling to one hub page.

### Key decisions
- **No redirect from the old `/bags-and-accessories`.** The site has never been public, so there are no
  external links or bookmarks pointing at it to preserve.
- **Image failure is handled with `onError`, not by trusting the DB's `images` array.** A filename being
  on record is not proof the file exists on disk — the fallback has to be render-time, not just
  "images.length === 0", or partially-seeded/partially-uploaded products break.

### How to verify
```
npm run dev   # client :5173, server :4001
```
Verified via a full headless-browser pass: homepage featured section (4 live products); `/handbags` (23
products); clicking the "Totes" tab correctly filters to 3 and updates the URL; sort-by-price-desc
re-orders results; clicking a card opens its PDP with the right title; the accordion opens/closes;
related products show (2, correctly excluding the current product from its own 3-item category); a
made-up product slug and a made-up category slug both render the real NotFound page; the "New Arrivals"
nav link lands on `/handbags?new=true` with the right heading. Zero unexpected console errors (only the
two expected 404s from the intentional bad-slug/bad-category checks).

### What's next
Phase 5: full-screen search overlay wired to a real `/api/search` endpoint (autofocus, debounced live
results, exact style-code match jumps straight to its PDP), plus a `/search?q=` results page reusing the
PLP grid.

---

## Phase 5 — Search Experience (2026-08-08)

### What was built
- **`GET /api/search?q=&limit=`** (`server/src/routes/search.js`, public, unauthenticated): substring
  match (case-insensitive `LIKE`) across name, style code, category, and colorway. Queries under 2
  characters return an empty result set rather than the whole catalog.
- **Live search overlay** (`src/components/SearchOverlay.jsx`, fully rewritten — Phase 1 shipped this as
  inert chrome with a "coming soon" label, which is now gone): typing debounces 250ms then calls
  `/api/search` (capped at 6 results for the dropdown), showing a thumbnail/name/style-code/price row per
  match, with loading and "no results for..." states.
- **Exact style-code / slug jump**: pressing Enter first tries `getProduct(query)` — the same
  slug-or-style-code lookup the PDP itself uses — and if it resolves, navigates straight to that
  product's page. Only falls through to the `/search?q=` results page if that exact lookup 404s. This is
  the behavior the very first request in this project asked for: "some products will have unique ids
  when searched through search bar... all the details and page would appear."
- **`/search?q=` results page** (`src/pages/Search.jsx`): reuses `ProductGrid` and `CategoryIntro`
  exactly as the PLP does, so results look identical to browsing a category. Handles empty query,
  loading, and no-results states.
- **`src/lib/api.js`**: added `search(q, limit)`.

### Key decisions
- **Exact-match-first via the existing PDP lookup, not a special search flag.** `/api/products/:idOrSlug`
  already matches by slug or style code — reusing it for the "jump straight to PDP" behavior means there's
  one lookup rule to keep correct, not two.
- **Debounce in the component, not a shared hook.** One overlay, one call site — a reusable
  `useDebouncedValue` hook would be premature abstraction for a single usage.

### How to verify
```
npm run dev   # client :5173, server :4001
```
Verified via a full headless-browser pass: typing "tote" in the overlay returns 3 live results; clicking
one navigates to its PDP and closes the overlay; a nonsense query shows the no-results state; submitting
an exact style code (`1BA144-G8V6`) via Enter jumps straight to `/product/galleria-top-handle`;
submitting a partial word ("leather") via Enter lands on `/search?q=leather` showing 5 matches across
categories; Escape closes the overlay. No unexpected console errors (the one 404 logged is the expected,
handled outcome of the exact-match attempt for "leather" before it falls back to the results page).

### What's next
Phase 6: mobile polish (mega-menu drawer already exists from Phase 1, revisit mobile search/PDP gallery),
micro-interactions, accessibility pass (focus management in the search overlay and mega-menu, aria
labels, keyboard nav), per-page SEO meta/OG tags + sitemap, image lazy-loading and route-level code
splitting.

---

## Phase 6 — Polish, Responsiveness, Performance, SEO (2026-08-09)

### What was built

**SEO**
- `Seo` component (`src/components/Seo.jsx`) using **React 19's native support for hoisting
  `<title>`/`<meta>` rendered anywhere in the tree into `<head>`** — no head-management library needed.
  Wired into every page: dynamic titles, descriptions, Open Graph tags, and a product-specific `og:image`
  on the PDP. Search and NotFound pages set `noindex` deliberately (see below).
- **Server-generated `/sitemap.xml` and `/robots.txt`** (`server/src/routes/sitemap.js`, mounted under
  `/api` and rewritten to clean paths via the Vite proxy in both dev and preview) — the sitemap enumerates
  every static route, all 7 categories, and every live product slug straight from the DB, so it never
  drifts from the real catalog. Both use a new `SITE_URL` env var for absolute URLs rather than trusting
  `req.protocol`/`req.get('host')`, which would resolve to the API's own internal host once client and
  server are deployed separately (see Key Decisions).
- **Fixed a systemic heading-hierarchy bug**: `CategoryIntro` and the About page's intro block both
  hardcoded `<h1>`, duplicating the real page `<h1>` from `Hero` and causing product-card `<h3>`s to skip
  a level. `CategoryIntro` now takes a `level` prop (1 when there's no Hero above it, e.g. Search; 2
  otherwise) and About's intro is now `<h2>`. Verified with a full heading-tag audit across every page —
  all now run cleanly h1 → h2 → h3 → h4 with no skips or duplicates.

**Accessibility**
- **Mega-menu is keyboard-operable**: focusing "Handbags" opens the flyout (not just `:hover`), Escape
  closes it and returns focus to the trigger, `aria-haspopup`/`aria-expanded` reflect state.
- **Search overlay has a real focus trap**: Tab cycles within the dialog instead of escaping into the page
  behind it, and closing (via Escape, a result click, or submit) returns focus to whatever triggered it.
- **Skip-to-content link** (visually hidden until focused) as the first focusable element on every
  storefront page.
- Fixed a genuine WCAG 2.5.3 (Label in Name) violation on the footer's social icons — `aria-label`
  ("Instagram") didn't contain the visible text ("IG"), which mismatches what a sighted user reads
  against what a screen reader announces. Replaced with visible text + an `.sr-only` expansion instead of
  an unrelated `aria-label`.
- `prefers-reduced-motion` respected for the new page-transition animation (below).

**Mobile / responsiveness**
- PDP gallery is now swipeable on touch devices (native `touchstart`/`touchend`, no library).
- Admin product table scrolls horizontally within its own container on narrow screens instead of
  breaking the page layout; admin form grid collapses to one column below 720px.

**Performance**
- **Route-level code splitting** via `React.lazy`/`Suspense`: the admin app and the storefront are
  separate bundles (customers never download admin JS/CSS and vice versa), and every storefront page is
  its own chunk. Confirmed in the build output — e.g. `ProductDetail` (4KB), `AdminApp` (12.7KB), and a
  shared `index` vendor chunk are all loaded independently.
- `loading="lazy"` on below-the-fold product images (grid hover images, PDP thumbnails, search result
  thumbnails); the PDP's main image and the first 4 grid images stay eager since they're likely
  above-the-fold / LCP candidates.
- Google Fonts CSS switched from a render-blocking `<link rel="stylesheet">` to the standard
  preload-then-swap pattern (`media="print" onload="this.media='all'"` + `<noscript>` fallback).
- Added `compression` middleware to the Express API — JSON responses (e.g. `/api/products`) are now
  gzipped; this was a real gap, not just a preview-server artifact (verified via `curl -H
  "Accept-Encoding: gzip"` before/after).
- **Fixed a real, severe layout-shift bug** (see Key Decisions) by building proper loading skeletons for
  the PDP and Search pages that mirror the final layout's shape, instead of a bare "Loading…" line.
- Subtle route-transition fade-in (`.page-fade-in`, keyed on `location.pathname` in
  `StorefrontLayout.jsx`) as the one micro-interaction added this phase — kept deliberately minimal.

### Key decisions
- **The sitemap/robots.txt bug was worth stopping for.** Initially built using
  `req.protocol`/`req.get('host')`, which resolved to the *API's* own host (`localhost:4001`) rather than
  the public site (`localhost:5173`) — correct-looking code that would have silently shipped a broken
  sitemap once client and server are on separate production hosts, exactly the architecture this project
  is heading toward in Phase 7. Fixed with an explicit `SITE_URL` config value instead of trusting the
  request.
- **The CLS bug was the most significant finding this phase.** A Lighthouse audit on the PDP first came
  back with **performance 73 and a raw CLS of 0.69** (the "poor" threshold is 0.25) — caused by the page
  going straight from a one-line "Loading…" paragraph to the entire populated layout (gallery + info +
  related products) in one jump, shoving the footer down by roughly a full viewport height. A first
  attempt at only reserving space for the async-loaded "You May Also Like" section had **zero effect**
  (identical CLS down to the decimal) because on a fast local API both fetches resolve close enough
  together that the intermediate state is never painted — the real fix had to mirror the *entire* final
  layout's shape from the very first render, not patch the second data fetch. After building a proper
  skeleton, performance went to 94-97 and CLS dropped out of the failing-audits list entirely. Applied the
  same pattern to Search once the same root cause was confirmed there too (CLS 0.21 → gone, performance
  75 → 95).
- **`noindex` on Search intentionally tanks that page's Lighthouse SEO score (63) — this is correct, not
  a bug.** Search-results pages are classic thin/duplicate content and shouldn't be indexed; Lighthouse's
  generic `is-crawlable` audit doesn't know that context. Every other page scores SEO 100.
- **Lighthouse chrome-launcher's temp-directory cleanup errors on Windows** (`EPERM` on `rmSync`) after
  every run in this environment — cosmetic only, the JSON report is written successfully before the
  cleanup step fails. Worth knowing if this is re-run rather than treating it as a failed audit.

### How to verify
```
npm run build && npm run preview   # client :4173 (proxies /api, /sitemap.xml, /robots.txt to :4001)
npm run dev --prefix server        # or the combined `npm run dev` for iterative work
```
Final Lighthouse scores (production build, mobile emulation) across all main pages:

| Page | Performance | Accessibility | Best Practices | SEO |
|---|---|---|---|---|
| Home | 97 | 100 | 100 | 100 |
| Handbags (PLP) | 94–95 | 100 | 100 | 100 |
| Product Detail | 94 | 100 | 100 | 100 |
| About | 95 | 100 | 100 | 100 |
| Search | 95 | 100 | 100 | 63 (intentional `noindex`) |

Also verified via headless-browser pass: skip-link is the first Tab stop; mega-menu opens on keyboard
focus and Escape closes it + returns focus; search overlay traps Tab and returns focus to the search
button on close; heading tags run h1→h2→h3→h4 with no skips on every page; mobile viewport (390px) has no
horizontal page overflow anywhere, including the admin table. Zero unexpected console errors throughout.

### What's next
Phase 7: production build/env config for client and server, CORS lockdown, secrets-handling review, and
hosting recommendations. Admin authentication is already in place (see the "Admin Authentication" entry
above), so Phase 7 is deployment mechanics rather than a security gate.

---

## Logo Typography (2026-08-09)

Small design change outside the phase structure, at your request. Real product photography and a logo
image file weren't available to drop in, so this addresses the "make it look real" ask through
typography instead of assets.

### What was built
- Added **Bodoni Moda** (a high-contrast Didone serif — the kind of typeface real fashion houses use for
  logotypes, e.g. Vogue-adjacent editorial branding) as a new `--font-logo` token, used only by
  `Logo.jsx`/`Logo.css`. Body copy, nav, and headings are untouched — still the clean Jost sans from
  Phase 1, so the logotype now reads as a deliberate, designed brand mark instead of just larger nav text.
- Retuned `Logo.css` sizing/letter-spacing for the new font: serif Didones carry their own visual weight
  and don't need the extreme tracking (`0.3em`+) the sans version required to look intentional — reduced
  to `~0.1–0.14em` and bumped font size slightly to compensate for a serif's lighter apparent weight at
  the same size.
- Loaded via the same preload-then-swap pattern from Phase 6 (`index.html`), so this doesn't reintroduce
  a render-blocking font request.

### Key decision
- **Product photography is still outstanding** — you confirmed no image files are ready yet. The
  `/public/products/<slug>/` convention and graceful placeholder fallback from Phases 2–4 are unchanged
  and ready to receive real photos whenever they're supplied; nothing else needs to change on the code
  side when that happens.
  *(Outdated within hours — see "Real Product Photography" below, which supersedes this. The photos
  existed the whole time in a differently-named folder that earlier searches missed.)*

### How to verify
`npm run dev`, check the wordmark in the navbar (white background) and footer (black background) — both
render the serif "DIVELORA" cleanly at full contrast. Verified at desktop (1440px) and mobile (390px)
widths via headless browser.

---

## Real Product Photography (2026-08-09)

Supersedes the "no image files ready yet" note above — you'd actually dropped 8 real product photos into
a `Products/` folder at the project root (not `public/products/`, which is why earlier searches missed
it) plus a `logo.jpeg` brand mockup. This entry covers the 8 product photos; the logo image has a
non-transparent cream background that would need cropping/editing to use directly as the nav/footer
mark, so it wasn't wired in — the Bodoni Moda typographic logo from the previous entry stands for now.

### What was built
- **`server/src/scripts/assignProductImages.js`** (new, one-off maintenance script): copies each source
  photo into `/public/products/<slug>/1.jpg` **and** updates that product's `images` field in the
  database — both steps matter, since `productImageUrl()` (`src/lib/api.js`) resolves from the DB field,
  not by scanning disk. A file sitting in the folder with no matching DB entry would never render.
- Manually matched each of the 8 photos to the best-fitting real product by category and appearance
  (not arbitrary — e.g. the cream floral bag went to the "Soft Nappa Shopping Tote" whose seed colorway
  was already "Talco"/cream; the dark structured top-handle with gold hardware went to "Galleria
  Top-Handle," the flagship icon product). Where a photo's actual color/material clearly didn't match
  the seed data (e.g. a product seeded as "Avorio" ivory that was about to get a brown python-embossed
  photo), corrected the `colorway`/`material` fields too, so the text and the photo agree:

  | Product | Photo | Fields corrected |
  |---|---|---|
  | Soft Nappa Shopping Tote | cream floral tote | — |
  | Structured Box Top-Handle | brown/gold python top-handle | colorway → Cognac, material → python-embossed |
  | Mini Top-Handle | black/gold zebra top-handle | material → zebra-embossed |
  | Galleria Top-Handle | dark brown smooth leather, gold clasp | — |
  | Structured Saffiano Tote | mint floral structured tote | colorway → Mint / Nero |
  | Pebbled Leather Hobo | black crocodile-embossed hobo | colorway → Nero, material → crocodile-embossed |
  | Canvas & Leather Tote | hand-painted floral canvas tote | colorway → Multicolor |
  | Leather Wristlet Pouch | green crocodile-embossed pouch | colorway → Verde, material → crocodile-embossed |

- **Cleaned up 3 products that still carried placeholder image filenames from early Phase 2 seed data**
  that never had real files behind them (`quilted-nappa-shoulder-bag`, `saffiano-crossbody`,
  `chain-mini-bag`) — cleared their `images` array to `[]` now that this was a real content pass, so the
  DB stops claiming photos exist that don't. They fall back to the placeholder graphic like every other
  un-photographed product, same as before.

### Key decisions
- **Went through the same DB-driven `images` field the admin dashboard already uses, not a filesystem
  hack.** Running this as a Sequelize script (same pattern as `seedProducts.js`) rather than an
  authenticated multipart upload against the admin API was a pragmatic choice for a one-off bulk
  assignment — the *effect* is identical to uploading through `/admin`, just faster for 8 files at once.
- **8 photos, 23 products.** No attempt to stretch the photography further than it honestly covers —
  the other 15 products still show the placeholder graphic, which was always designed to look
  intentional rather than broken (see Phase 2/4). Totes, Top Handle, and one Shoulder Bag and one Clutch
  now have real photography; Crossbody, Mini Bag, and Travel categories are still fully placeholder.

### How to verify
```
npm run dev
```
Verified via headless browser: homepage's "Featured This Season" now shows 3 real photos among 4; the
full `/handbags` grid shows 8 real photos mixed with 15 placeholders; the Galleria Top-Handle PDP shows
its real hero photo plus two real "You May Also Like" photos (both other Top Handle products also have
real photography). Zero console errors.

---

## Favicon (2026-08-09)

### What was built
- Cropped the decorative flourish/monogram from `logo.jpeg` (the gold-foil brand mockup found alongside
  the product photos) into a standalone square mark, using `sharp` to extract and resize it to
  `favicon-32.png` and an `favicon-180.png` apple-touch-icon. The full wordmark wasn't usable as-is — a
  wide horizontal logotype reads as noise at 16–32px — but the compact scroll/knot emblem beneath it
  works well as a square icon on its own, at any size.
- Replaced the old generic `favicon.svg` (from the original Phase 0 template) in `index.html` with the
  two new PNGs; deleted the unused SVG and an unreferenced 512px variant generated along the way.

### Key decision
- **Cream background kept, not removed.** Unlike the navbar/footer logo (which sits on white or black
  and needed transparency), a favicon is expected to have a background — browser tabs render it as a
  small solid square regardless. The logo's cream paper tone reads fine here and didn't need editing.

### How to verify
`npm run dev`, check the browser tab icon, or `curl -o /dev/null -w "%{http_code}" http://localhost:5173/favicon-32.png` → 200.

---

## Banner Management System (2026-08-09)

Every Hero section (Home, Handbags listing, About) was hardcoded in each page's source since Phase 1.
This moves them into the database, manageable through `/admin`, with support for **image or video**
backgrounds and a **rotating carousel** when a placement has more than one active banner — the three
scope decisions (all 3 placements, carousel not single-banner, full text+media control) were confirmed
with you before building, since each meaningfully changes the amount of work involved.

### What was built
- **`Banner` model** (`server/src/models/Banner.js` → `Divalora_banners`): `placement` (`home` /
  `handbags` / `about`), `mediaType` (`image` / `video`), `mediaFilename`, `posterFilename` (video poster
  frame), `eyebrow`/`title`/`subtitle`/`ctaLabel`/`ctaTo` (the full text content, not just media),
  `tone` (reuses Hero's existing light/dark text-color system), `isActive`, `sortOrder`.
- **Admin API** (`server/src/routes/adminBanners.js`, protected): full CRUD, `PATCH .../flags` for the
  Active toggle, `PATCH .../reorder` (scoped per-placement in the UI, though the endpoint itself is
  agnostic), media upload/delete, and a separate poster upload endpoint for video banners.
- **Video upload support**: `uploadBanner` multer instance (`server/src/middleware/upload.js`) accepts
  JPEG/PNG/WEBP *or* MP4/WEBM, 30MB limit (vs 8MB/image-only for product photos) — a deliberately
  separate instance from the existing product-image `upload`, so product uploads keep their tighter
  limit and format restriction.
- **Public API**: `GET /api/banners?placement=` returns only active banners for that placement, ordered
  by `sortOrder`. No auth — same as products/categories/search.
- **Default banners seeded** (`server/src/seeders/seedBanners.js`, `npm run seed:banners --prefix
  server`): one banner per placement using the *exact* copy that used to be hardcoded in
  Home/Handbags/About, no media attached — so migrating to this system didn't change what visitors see
  at all until banners are actually edited.
- **`Hero.jsx` extended**, not replaced: new `mediaUrl`/`mediaType`/`posterUrl` props render a real
  `<img>` or `<video autoPlay muted loop playsInline>` full-bleed background in place of the CSS gradient
  `ImagePanel`, with the same `onError`-triggered graceful fallback pattern used for product photos since
  Phase 4 — a banner with a broken/missing media file quietly falls back to the placeholder gradient
  instead of showing a broken image/video.
- **New `BannerCarousel.jsx`** (`src/components/BannerCarousel.jsx`) wraps `Hero`: fetches banners for a
  placement, and:
  - **0 banners** (or still loading) → renders the page's hardcoded `fallback` prop, so a hero is never
    blank and never causes layout shift (Hero's height is fixed regardless of content, so swapping
    fallback → real banner on load doesn't repeat Phase 6's CLS mistake)
  - **1 banner** → renders it directly, no carousel chrome
  - **2+ banners** → full carousel: autoplay every 6s (pauses on hover, resumes on mouse-leave, respects
    `prefers-reduced-motion` by disabling the timer while keeping manual controls), prev/next arrows,
    dot indicators, swipe on touch, and left/right arrow-key navigation when focused
  - Each slide is `<Hero key={banner.id} .../>` — the `key` forces a clean remount per slide, which
    matters for video banners specifically (the previous slide's video actually stops rather than
    continuing to play off-screen)
- **Admin UI**: new "Banners" tab in `AdminLayout`'s nav (added actual navigation between admin sections
  for the first time — previously only Products existed). `AdminBannerList.jsx` groups banners by
  placement (three sections, each with its own +New / reorder / Edit / Delete, matching how the carousel
  actually works per-placement) rather than one flat table. `AdminBannerForm.jsx` handles text fields,
  media upload with inline preview (video preview uses native `<video controls>`), a separate poster
  upload that only appears once a video is attached, and media removal.
- **Home/Handbags/About** now render `<BannerCarousel placement="..." fallback={{...}} />` instead of
  `<Hero .../>` directly, with `fallback` set to the exact props each page used to hardcode.

### Key decisions
- **Fallback-first loading, not a loading skeleton.** Unlike the PDP/Search CLS fix in Phase 6 (which
  needed a real skeleton because those pages' *layout* changed shape between loading and loaded), Hero's
  height is fixed by CSS regardless of content — so simply rendering the `fallback` Hero synchronously
  while banners load, then swapping to real data once fetched, causes zero layout shift. No skeleton
  needed here.
- **Video decode failure was validated, not just theorized.** Testing used a minimal real MP4 that,
  it turned out, Chromium's headless decoder rejected — the `onError` handler caught it and fell back to
  the placeholder gradient exactly as designed, with the correct tone, no visual glitch, no console
  crash. This is the same defensive pattern proven for product photos in Phase 4, now confirmed to hold
  for video too. (A proper video encoder wasn't available in this environment to produce a guaranteed-
  decodable test file — the upload/storage/type-detection pipeline is fully verified; actual smooth
  autoplay playback should be spot-checked once a real, properly-encoded video is uploaded.)
- **Found and fixed a real mobile bug during verification**: the carousel's prev/next arrows were
  vertically centered on the whole hero, which collided with the title/subtitle text on narrow screens
  once a real subtitle was present. Fixed by moving arrows to the bottom corner band alongside the dots
  on mobile — clear of the text regardless of how many lines it wraps to, rather than depending on
  guessing safe padding values.
- **Reorder and grouping are per-placement in the UI, global in the API.** The `/reorder` endpoint just
  applies whatever `sortOrder` values it's given — it doesn't know or care about placement — because the
  admin list only ever sends reorder requests scoped to one placement's banners at a time. Simpler than
  teaching the endpoint about grouping it doesn't otherwise need to know about.

### How to verify
```
npm run migrate --prefix server       # creates Divalora_banners
npm run seed:banners --prefix server  # seeds 1 default banner per placement (safe to re-run, skips existing)
npm run dev
```
Verified via a full headless-browser pass: all three pages render their seeded default banner with the
exact original copy (zero visual change from before this feature existed); admin login → Banners tab →
grouped by placement correctly; created a second Home banner, uploaded a real video file to it — admin
preview correctly showed a `<video>` element with controls; uploaded a poster image; on the storefront,
the Home hero correctly became a 2-dot carousel with working prev/next arrows, working left/right
keyboard navigation, and working touch swipe (tested via dispatched touch events at a 390px viewport);
the video failed to decode and gracefully fell back to the correct-toned placeholder rather than
breaking; deleting the test banner cascaded to remove its uploaded files with nothing orphaned on disk.
Fixed the mobile arrow/text collision bug found during this pass. Zero unexpected console errors
throughout.

### What's next
Phase 7: production build/env config for client and server, CORS lockdown, secrets-handling review, and
hosting recommendations.

---

## E-Commerce Phase 1 — Lead Capture & Security Hardening (2026-12-05)

Tracked in `ROADMAP.md` → Phase 1.

### What was built
- **`Divalora_leads` table** (`server/src/models/Lead.js`): one table for newsletter sign-ups, contact
  messages and product enquiries. Has a CRM `status` column (new → contacted → interested → converted →
  lost) ready for the Phase 2 pipeline, and snapshots the product name/slug at enquiry time.
- **`POST /api/leads`** (`routes/leads.js`): validates input, accepts phone *or* email, normalises
  Indian phone numbers, de-duplicates newsletter emails, hidden honeypot field (`website`) silently drops
  bots, rate-limited to 10 submissions / 15 min / IP.
- **Footer newsletter** now actually saves (it previously showed "Thank you" and discarded the email).
- **`/contact` page** with a shared `LeadForm` component; added to the sitemap; footer "Contact Us" link wired.
- **"Enquire About This Bag"** button on every product page, opening the same form tied to that product.
- **Admin → Leads** (`/admin/leads`): filter by source/status, search, click-to-call, WhatsApp and email
  links, link to the enquired product, change status inline. API: `GET/PATCH /api/admin/leads`.
- **Security**: `helmet` headers, `x-powered-by` off, CORS restricted to `SITE_URL` with credentials,
  JSON bodies capped at 100 KB, admin login rate-limited (10 failed tries / 15 min), `TRUST_PROXY` env
  for correct client IPs behind a production proxy.
- **₹ pricing**: `formatPrice` uses Indian grouping for INR; new products default to INR (model + admin form).

### Key decisions
- Phone is optional but offered first — Indian shoppers usually prefer a call or WhatsApp reply.
- Honeypot + rate limit instead of a CAPTCHA, to keep the forms frictionless. Add Cloudflare Turnstile
  later if spam gets through.
- Existing products were **not** converted to INR — exchange-rate conversion would produce wrong prices.
  Real INR prices should be entered in the admin (Price + Currency fields).

### How to verify
```
npm run migrate --prefix server   # creates Divalora_leads (already run on RDS)
npm run dev
```
Submit the footer form, `/contact`, and a product enquiry, then check `/admin/leads`.
Verified via curl: validation errors (400), honeypot (201, not stored), 429 after 10 rapid posts,
`/api/admin/leads` returns 401 without a session and the lead list with one.

---

## E-Commerce Phase 2 — Built-in CRM (2026-12-05)

Tracked in `ROADMAP.md` → Phase 2. Lives inside the existing admin at `/admin`.

### What was built
- **Staff accounts** (`Divalora_staff`): roles Owner (everything + Team), Manager (CRM + products/banners),
  Sales (CRM only). Login by username or email; the session is re-checked against the DB on every
  request, so deactivating someone takes effect immediately. **First run:** while the staff table is
  empty, the old `ADMIN_USERNAME` / `ADMIN_PASSWORD_HASH` login from `server/.env` creates the first
  Owner (named "Owner" — rename it under Team). After that, `.env` admin credentials are no longer used.
- **Contacts** (`Divalora_contacts`): one record per person. Website submissions are matched by phone
  (normalised to `+91…`) or email; an email-only newsletter contact is auto-merged when the same
  person later sends phone + email. Newsletter-only subscribers stay off the pipeline (`is_prospect`).
  Former Lost/Converted contacts who enquire again go back to New.
- **Timeline** (`Divalora_activities`): staff log notes, calls, WhatsApp, emails, meetings; website forms,
  stage changes, assignments and merges are logged automatically. Logging a call/message on a New
  lead moves it to Contacted.
- **Follow-ups** (`Divalora_tasks`): due date/time, assignee, done checkbox; "today" uses India time.
- **Screens**: Dashboard (period stats, win rate, pipeline funnel, most-enquired bags, sources, recent
  activity, alerts for due follow-ups and unassigned leads), Contacts (views, search, filters in the
  URL, pagination, add contact), Contact page (call / WhatsApp with greeting / email, stage bar,
  assign, tags, follow-ups, website submissions, timeline), Pipeline board (drag & drop + per-card
  menu), Follow-ups, Team (owner), My Account (change password).
- **CSV export** (owner/manager): Excel-safe (BOM, formula-injection guard, phones as text).
- Removed the interim `/admin/leads` page and `Divalora_leads.status` — the contact's stage replaces it.
- Products list moved from `/admin` to `/admin/products`; `/admin` is now the CRM dashboard.

### Key decisions
- Role gates in `app.js` depend on mount order (all routers share `/api`) — see the comment there.
- No DB foreign-key constraints (shared database, tables synced independently); relations are in code.
- Auto-merge only when unambiguous (the email-only record has no phone). No manual merge UI yet.

### How to verify
```
npm run migrate --prefix server   # creates staff/contacts/activities/tasks (already run on RDS)
npm run dev
```
Sign in at `/admin` with the existing admin login → becomes Owner. Submit a product enquiry on the
storefront → appears in Contacts and on the Pipeline. Verified via API with temporary accounts
(since deleted): contact merging, stage/assignment logging, tasks, tags, pipeline, dashboard, CSV,
and that Sales gets 403 on products, banners, export, team and contact deletion.

---

## Admin UI Refresh — Interactive Dashboard (2026-12-05)

### What was built
- **New app shell** (`src/admin/AdminLayout.jsx`): dark sidebar with icons and live badges (my follow-ups
  due, unassigned new leads; polled every 60 s and refreshed on the `crm:changed` window event), user
  card with role, slide-out menu on mobile. Top bar with **customer search** (`crm/GlobalSearch.jsx` —
  type-ahead, arrow keys + Enter, `/` to focus) and an **Add contact** button (also the `N` shortcut).
- **Dashboard** (`crm/CrmDashboard.jsx`): greeting + date, auto-refresh every 60 s with "Updated …",
  quick-action cards, clickable stat cards with trend vs the previous period, **daily chart**
  (`crm/DailyChart.jsx` — leads / enquiries / sign-ups, hover/tap/arrow-key tooltip, table view),
  **My follow-ups** with tick-to-complete, **Needs attention** (new uncontacted leads, oldest first,
  with WhatsApp (pre-filled message naming the bag) / Call / Assign to me), clickable pipeline funnel,
  top bags, lead sources, recent activity, loading skeleton.
- API: `/api/admin/crm/dashboard` now returns `{current, previous}` totals, an IST-day `daily` series,
  `myTasks` and `attention`; new lightweight `/api/admin/crm/badges`.

### How to verify
Checked with headless Edge screenshots at 1440 px and 390 px (no horizontal overflow on mobile,
tooltip, header search dropdown, mobile menu) using temporary seeded data, since removed.

---

## CRM Round 3 — Templates, Merge, Notifications, Polish (2026-12-05)

### What was built
- **WhatsApp templates** (`Divalora_message_templates`, 6 starters seeded by `migrate`): placeholders
  `{name} {product} {staff} {store}`. Admin → Settings → WhatsApp templates (owner/manager) with live
  preview and ordering. Every WhatsApp button (contact page, dashboard "Needs attention") is now a
  picker; choosing one opens wa.me with the text and logs it on the timeline (a New lead → Contacted).
- **Duplicates & merge**: `GET /api/admin/contacts/duplicates` groups contacts by same name or same
  last-10 phone digits; `POST /api/admin/contacts/:id/merge {sourceId}` moves submissions, timeline,
  follow-ups and tags, fills missing details and notes any conflicting phone/email on the timeline.
  UI: Contacts → Find duplicates, and "Merge…" on a contact page (owner/manager).
- **Notifications**: `services/mailer.js` (nodemailer, any SMTP — `SMTP_*`, `MAIL_FROM` in `.env`;
  when `SMTP_HOST` is empty emails are only logged as `[mail disabled]`). Instant email on each new
  enquiry / Contact Us message (to the assignee, else everyone with alerts on); morning summary at
  `DIGEST_HOUR_IST` (default 9) with due/overdue follow-ups and waiting leads, sent at most once per
  person per IST day (`staff.last_digest_on` claimed atomically). My Account: email, toggles, test
  buttons. In-app: a toast pops when a new enquiry arrives (badge poll every 30 s).
- **Contacts list**: saved views (My leads, New & unassigned, Interested, Gone quiet 7+ days,
  Customers, Newsletter, Everyone), collapsible filters incl. "quiet N days", row checkboxes with a
  bulk bar (stage / assign / tag / delete — `POST /api/admin/contacts/bulk`), inline stage menu,
  click a tag to filter, card layout on phones.
- **Follow-ups**: quick-add bar, Overdue / Later today / Upcoming groups, snooze (tomorrow / 3 days /
  next week), call button.
- **Pipeline**: call button and a "Quiet N days" badge on cards untouched for a week.

### Not verified
- Real email delivery: no SMTP account is configured, so only the disabled/logging path was tested.

---

## E-Commerce Phase 1 — Completion (2026-12-05)

### What was built
- **Store settings** (`Divalora_settings`, `services/settings.js`, Admin → Settings → Store settings):
  WhatsApp, care phone/email/hours, social links, legal name/address/GSTIN, dispatch days, shipping
  fee, free-shipping threshold, return window, GA4 ID. Validated server-side; public subset served
  at `/api/site-config` and inlined into the page in production.
- **Storefront**: floating WhatsApp button + "Ask on WhatsApp" on product pages (hidden until a number
  is set); policy pages at `/policies/{shipping,returns,privacy,terms,care}` and `/faq`, worded from
  the settings; every footer link wired; social icons only for configured accounts; cookie banner +
  GA4 loaded only after consent, SPA page views, `generate_lead` / `sign_up` / `whatsapp_click` events.
- **Images**: `services/images.js` (sharp) — every upload becomes a fallback JPEG (original kept if
  already clean and smaller) + WebP at 400/800/1600 (banners 960/1920), EXIF stripped, unique
  filenames (fixes the old `N.jpg` overwrite bug and stale browser caches). `srcset`/`sizes` on
  product cards, product page, search and banners. `npm run images:optimize --prefix server` for
  existing / hand-copied photos. Editorial photos got WebP copies.
- **Storage**: `services/storage.js` — `local` (default, `public/` or `UPLOADS_DIR`) or `s3`
  (S3 / R2 via `S3_*`, `MEDIA_BASE_URL`). Product slugs validated; slug can't change while photos exist.
- **SEO**: `services/renderPage.js` serves `dist/index.html` with per-page title, description,
  canonical, Open Graph/Twitter tags, Product JSON-LD and correct 404 status; client removes the
  `data-ssr` tags on boot. Organization JSON-LD on the home page. Sitemap includes policy pages;
  `/sitemap.xml` + `/robots.txt` served at the root in production.
- **Production**: `SERVE_CLIENT` (default on in production) serves dist + uploads with 1-year
  immutable caching for hashed assets/media; helmet CSP with per-request nonce, HSTS in production;
  refuses to start in production with a short `JWT_SECRET` or non-https `SITE_URL`; graceful
  shutdown; `[error]` / `[client-error]` logging (`POST /api/client-errors`); `npm run backup
  --prefix server` (JSON export of all tables); root `npm start` / `npm run build:prod`; `Dockerfile`;
  `DEPLOYMENT.md`; complete `server/.env.example`.

### Verified
Production mode run locally on :4002 — page titles/OG/JSON-LD per route, 404s, sitemap/robots,
media/asset cache headers, CSP with no browser errors (headless Edge), GA script loads only after
consent, settings validation + Sales 403. Dev mode unaffected.

### Not verified
Docker build (Docker not installed), S3/R2 driver (no bucket), real email delivery (no SMTP).

---

## E-Commerce Phase 3 — Accounts, Variants, Wishlist & Bag (2026-12-06)

### What was built
- **Versioned migrations** (umzug): `server/src/db/umzug.js`, `migrations/0001-baseline.js` (creates
  the pre-Phase-3 tables only if missing) and `0002-customers-variants-cart.js` (explicit
  `createTable`s, ENUM widening, `Divalora_leads.items`, one default variant per product with stock
  untracked). `npm run migrate --prefix server` applies pending ones; `-- status` lists them.
  Backup now reads tables directly, so it works even before a migration.
- **Variants & stock** (`Divalora_product_variants`): SKU, colour, size, stock (null = untracked),
  optional price, per-option photos. Storefront gets `variants` (availability in_stock / low_stock
  (≤3, "Only N left") / sold_out, never exact counts) and `soldOut`. Admin → product → Options &
  stock (quick ± stock, waiting-alert counts). Restocking a sold-out option emails "back in stock"
  requests; phone-only requests become CRM follow-ups.
- **Customer accounts** (`Divalora_customers`, own `divalora_session` cookie with `aud: customer`,
  30 days, `token_version` revocation): email+password (bcrypt, reset via hashed one-hour token),
  mobile OTP (6 digits, hashed, 10 min, 5 attempts, 30 s resend, 5/hour/number, MSG91 or dev log),
  Google (ID token verified server-side, links by verified email). Profile, password, addresses (Indian
  states, PIN validation, default address). Every account is linked to a CRM contact.
- **Wishlist & bag**: guests in localStorage, signed-in on the server, merged on sign-in (race-safe).
  `/cart/preview` prices guest bags. Bag drawer, `/bag`, `/wishlist`, `/account`, `/account/reset`;
  header account/wishlist/bag icons with counts; hearts and "Sold out" on product cards.
- **Order requests** (until Phase 4 checkout): `POST /api/order-requests` sends the bag (+ chosen
  address) to the CRM as an `order_request` lead with line items and a DV reference; staff are
  alerted like other leads; the saved bag is cleared.
- **CRM**: contact page shows a "Website account" panel (sign-in methods, bag now, wishlist,
  addresses) and order-request line items; new sources "Website account" and "Order request".

### Verified
API end-to-end with temporary accounts (register/login/logout, wrong password, duplicate email,
OTP incl. new-user name step, resend cooldown, reset link single-use + signs out other sessions,
addresses, bag/wishlist + merge, order request, sold-out blocking, stock alerts + restock follow-up,
staff cookie rejected as customer). Headless-browser screenshots of guest and signed-in flows,
admin options editor and CRM panel. All test data removed.

### Not verified
Real SMS (no MSG91 account), Google sign-in (no client ID), password-reset email delivery (no SMTP).

---

## Website Management — Admin → Website (2026-12-06)

### What was built
- **Content store** (migration `0003-website-content.js`): `Divalora_content` (one JSON document
  per key: `page:home`, `page:about`, `page:handbags`, `announcement`, `faq`),
  `Divalora_content_revisions` (last 30 per key) and `Divalora_media` (image library, files at
  `content/<name>` with 800/1600 WebP variants). `services/content.js` holds the original wording
  as defaults (used until a document is first saved) and a strict validator: known section types
  only, length limits, links must be `/path`, `https://`, `mailto:` or `tel:`, images must be
  `/editorial|products|banners/...` or `content/...`, unknown fields dropped.
- **Storefront**: Home and About render from sections (`components/PageSections.jsx`); the Handbags
  page banner/intro, the FAQ page and an `AnnouncementBar` (sets `--announce-h`, which offsets the
  fixed header and page) read from content. Content is inlined into `window.__SITE_CONFIG__` with
  the settings (30 s cache), so pages render without an extra request. Page `<title>`/description
  (client and server-rendered) come from each page's SEO fields. `SmartLink` lets buttons point to
  site pages or external links.
- **Admin** (`src/admin/website/`, owner/manager): Website overview; page editor with section cards
  (edit inline, ↑↓, hide/show, duplicate, delete, add from a type menu); shop page, announcement and
  FAQ editors; image library with alt text and in-use protection; image picker (upload, library,
  bundled site photos); link fields with page suggestions; sticky Save & publish bar with
  unsaved-changes warning; version history with restore and reset to original.
  Sidebar: Website → "Pages & content", Banners.

### Verified
API: save/validate (bad link, outside image rejected; HTML stays text; unknown fields dropped),
history + restore, announcement validation, media upload + variants, in-use delete refused,
Sales 403. Headless screenshots of every editor and of the live Home (with announcement), About
and mobile. Test content, revisions and media removed; pages back to original wording.

---

## E-Commerce Phase 4 — Checkout, Payments, Orders, Shipping, Returns (2026-12-06)

### What was built
- **Schema** (`0004-orders.js`): `Divalora_orders` (money snapshot, ship-to snapshot, payment and
  gateway ids, courier/AWB/Shiprocket ids, invoice no., lifecycle timestamps), `order_items`
  (price/tax snapshot, `stock_reserved`, `returned_quantity`), `order_events` (timeline, customer-
  visible or internal), `returns`, `counters` (gap-free order and per-financial-year invoice numbers
  under a row lock).
- **Order engine** (`services/orders.js`): quote (INR-only, stock check, shipping fee / free-above,
  GST-inclusive tax, COD eligibility incl. limit, Shiprocket serviceability + ETA), `placeOrder`
  (transaction with `SELECT … FOR UPDATE` on variants, stock reserved), online orders expire after
  30 min (job every 5 min releases stock), `markPaid` idempotent and late-payment-safe (auto
  refund), `cancelOrder` (restock, Shiprocket cancel, refund), `refundOrder` (Razorpay refund API or
  recorded COD bank refund), emails, team alert, CRM activity + stage → Converted.
- **Payments**: `gateways/razorpay.js` (Orders API, checkout signature, webhook HMAC on raw body,
  refunds; no SDK) and `gateways/fake.js` (development-only HMAC-signed test gateway, disabled
  when `NODE_ENV=production`). Webhooks get `express.raw` before `express.json`. CSP opens Razorpay
  hosts only when keys are set.
- **Shipping**: `gateways/shiprocket.js` (token login/refresh, serviceability, adhoc order, AWB,
  pickup, label, cancel) and `services/shipping.js` (Shiprocket or manual shipping, delivered — COD
  marked collected — and the tracking webhook).
- **GST invoice PDF** (`services/invoice.js`, pdfkit): taxable value + CGST/SGST (same state) or
  IGST, HSN, place of supply, amount in words (Indian system), refund note.
- **Storefront**: Checkout button on bag (Request-this-order kept as fallback / for non-INR),
  `/checkout`, Razorpay Checkout or test window (`shop/usePayment.jsx`), `/account/orders` and
  order page (progress, tracking, invoice, pay-now, cancel before packing, return request).
- **Admin**: Orders (tabs with counts, search incl. name/AWB), order page (confirm, pack, ship via
  Shiprocket or manual, deliver, cancel, partial refunds, internal notes, invoice, label),
  Returns queue, sales/stock cards on the dashboard, Orders sidebar badge, new-order toast,
  Store settings → Checkout / GST / Parcel, orders + lifetime value on CRM contacts.

### Bugs found and fixed during testing
- Shared Sequelize attribute object made `subtotal`/`total`/`discount` map to the same column
  (totals stored as 0) — each money column now gets its own definition.
- Dashboard loading skeleton referenced sales data (crashed while loading).
- Invoice PDF: non-Latin-1 characters (em dash) rendered as boxes — sanitised.

### Verified
Full flow via API and headless browser with a temporary INR product, settings and customer:
quote maths (₹25,000 incl. 18% → ₹3,813.56 GST), stock reserve/release, bad-signature rejection,
idempotent verify, COD, customer cancel, confirm → pack → ship → deliver, return → receive
(restock) → refund, unpaid expiry, late payment auto-refund, invoice numbering and contents,
other customer 404, webhook auth, Sales role 403 on refunds, stored DB values checked directly.
All test data removed.

### Not verified
Real Razorpay (no keys), real Shiprocket (no account), email delivery (no SMTP).

## Engagement features — sign-in gate, offers, reviews, AI assistant, world map (2026-12-23)

### What was built
- **Mandatory sign-in** before the shop (`StorefrontLayout.jsx` Gate + `shop/SignInGate.jsx`):
  email-first flow (look up → password / create account / Google-only / forgot), Google and
  phone OTP. Policy pages, `/faq` and `/account/reset` stay open. After signing in the shopper
  lands on the homepage (deep links go to the homepage too). Server-rendered meta tags are
  unchanged, but crawlers and link previews see only the sign-in screen in the browser.
- **Homepage slider** (Polène-style): warm studio ground, contained packshots, hover swap,
  edge arrows, staggered entrance. **Product cards**: sale “−X%” sticker, admin badge, colour
  count + dots, star rating, quick “Add to bag” (single-option bags; others open the page).
- **Sale prices**: `compareAtPrice` (“Was price”) and `badge` on products (Admin → Product).
- **Product page**: rating line, Like button with count, right-side reviews panel (summary,
  bars that filter, sort, write/edit with pending notice), `aggregateRating` in JSON-LD.
- **Reviews**: one per customer per bag, pending until approved in Admin → Reviews; publishing
  or unpublishing recalculates the bag's rating at once. Sidebar badge counts pending ones.
- **Offers** (Admin → Offers): automatic bag offer (default 20% from ₹50,000, prompt always
  shown below — set “Show the prompt when short by” to 100 for the strict “₹100 short” rule),
  promo codes (percent/flat, cap, minimum, dates, limits, first order), scratch-card campaign
  (one private one-use code per customer, revealed only when scratched). One offer per order —
  the better one; discount is split across lines and GST is computed on the net price.
- **Bag**: animated offer strip (progress, rolling amount, unlock burst), “Complete the look”
  row with quick add, gift card, bag-offer saving line. **Checkout**: promo code field
  (prefilled with the scratched code), discount row, notes.
- **Welcome pop-up** (Admin → Website → Pop-up & assistant): curtain-style opening, editorial
  image, scratch card or newsletter; delay and “show again after N days” (remembered only with
  functional-cookie consent).
- **AI assistant “Lora”** (`components/chat/ChatWidget.jsx`, `server/src/services/assistant.js`):
  Claude (`claude-opus-5-5`, streaming SSE), knows the catalogue, policies, bag offer and the
  shopper's last orders; shows product cards and a WhatsApp hand-off; history saved per
  customer; rate-limited. Offline fallback when no API credentials are configured.
- **World map** (Admin → World map, compact on the dashboard): likes, wishlist adds, orders and
  revenue per Indian state (tile cartogram) and per country (dotted map, no borders). Location
  from the delivery address / saved address, else an offline IP lookup (fast-geoip); the IP is
  not stored.
- **Privacy & cookies**: new cookie bar and preference centre (necessary / analytics /
  functional / marketing), long-form privacy & terms with sticky contents. Wording is a draft
  for legal review.
- Migration `0005-engagement` (backup taken first: `backups/divelora-2026-12-23T09-24-15.json`).

### Verified (API, temporary INR products, coupons and customer — all removed afterwards,
order/invoice counters reset)
Register; ₹49,900 bag → “₹100 short” status; 10% code applied; adding ₹200 unlocks the bag
offer and it beats the code (note shown); invalid code error; scratch card created hidden →
scratched → code; checkout with it (₹1,500 off) → test payment → order stored with line
discount and redemption; code then refused as used; invoice PDF 200; review submitted pending →
published → product rating 4.0 (1) and reviews summary updated; like count; wishlist/like/order
geo events located (Maharashtra); recommendations; admin endpoints 401 without a session;
assistant returns offline 503. `oxlint` clean, `vite build` passes.

### Not verified
Nothing was checked in a browser (looks, animations, scratch gesture, chat streaming UI, map).
Admin pages not exercised with a staff session. The AI assistant has not run against the
Claude API (no credentials on this machine). GST was 0% in settings during the test, so
GST-on-discount maths was not exercised end to end here.

## 2026-12-23 — Catalogue import from Google Drive

- 97 photos from the shared Drive folder were grouped into **16 bags / 37 colours** (`product-import/manifest.json`), collages split into single panels padded to 4:5 (`product-import/split.mjs`, order in `plan.json`), and imported with `product-import/import.mjs` (style codes `DV26-001`…`016`, one variant per colour, images per colour).
- Migration **0006-catalogue-import** (backup `backups/divelora-2026-12-23T10-40-35.json` first): `products.is_active` (Show on website) and `products.price_on_request`; category ENUM gains **Wallet** ("Wallets & Small Leather Goods", `/handbags/wallets`).
- Hidden products are excluded from listing, search, sitemap, recommendations, wishlist, chat assistant and SSR pages. Price-on-request bags show "Price on request", can't be added to the bag or checked out, and carry no `offers` in JSON-LD.
- All 16 new bags are **placeholder names, price ₹0, Price on request**: set real names/prices in Admin → Products and untick "Price on request".
- The 23 old USD sample products are hidden (`isActive=false`), not deleted — toggle them in Admin → Products → "On website".
- Navbar menus now list only categories that have products.

## 2026-12-23 — Product details, honest copy, moving category showcase

- **16 Drive bags filled in** (`product-import/details.json`, applied by `apply-details.mjs`): original names (Kamal, Chandra, Mira, Rani, Saanjh, Noor, Raat, Ratna ×2, Ira, Zoya, Lehar, Sherni, Tara, Shatranj, Gulmohar), descriptions, details incl. care, material and **estimated** dimensions, and **proposed INR prices**. All still `priceOnRequest` until the owner approves prices. Slugs unchanged (image paths depend on them).
- **Cut-outs**: backgrounds removed locally with rembg (`isnet-general-use`, scratch venv — not a project dependency), slivers trimmed, uploaded to the image library (36 Media items, transparent WebP sizes). Croc large is left out (only group shots).
- **New section type `categoryShowcase`** (Polène-style): category names roll upward in large Bodoni over an endless strip of cut-out bags; hover shows name + price; links open the product on that colour (`/product/:slug?colour=Lime`). Pause/play button (WCAG 2.2.2), pauses on hover/focus and off-screen, respects reduced motion. Editable in Admin → Website → Pages ("Moving category showcase": accent colour, speed, bags). Files: `src/components/CategoryShowcase.jsx/.css`, server validation in `services/content.js`, admin `SectionForm.jsx`/`sectionTypes.js`. Inserted on the homepage after the hero; old category tiles hidden.
- **Copy**: removed fabricated heritage (Milan 1913, four generations, Italian ateliers), another house's product names (Galleria, Re-Nappa, Re-Nylon, saffiano) and unverified sustainability claims from live content, banners, defaults and seeds; FAQ made global. The About page needs the owner's real story.
- **Fixes**: price-on-request product pages now show the colour picker (gallery switches colour); welcome popup image was passed as an object (broken image) — now uses `contentImage()`; popup art set to a DIVELORA product photo.

## 2026-12-23 — Selling worldwide: local prices, markets, international checkout

### What was built
- **Markets** (`server/src/services/markets.js`, Admin → Settings → **Markets & shipping**, `src/admin/MarketsPage.jsx`):
  INR stays the base. 14 currencies (INR, USD, EUR, GBP, AED, SGD, AUD, CAD, CHF, HKD, SAR, QAR, NZD, JPY — all
  Razorpay-supported; JPY has no minor unit) with an editable rate (₹ per 1 unit; defaults are placeholders —
  check before launch), markup % and rounding rule (exact / whole / nearest 5·10·50·100 / ending in 9 / 99), plus an
  optional "Look up today's rates" (open.er-api.com, no shopper data sent). Stored in `Divalora_settings` keys
  `markets` and `shippingZones` (defaults used until first save). Shared maths in `src/lib/currencies.js` and
  countries/dial codes/postcode rules in `src/lib/countries.js` — **copied** to `server/src/utils/` (keep in sync).
- **Per-product overrides**: `products.price_overrides` JSON (Admin → Product → "Prices in other currencies"); a
  "was" price keeps the same saving. Variants with their own INR price are converted.
- **Shopper market**: `X-Country` / `X-Currency` headers on every API call (`src/lib/market.js`, stored in
  localStorage `dv_market`); first visit uses the offline IP lookup (`GET /api/market`), else India. Country/currency
  selector in the header (desktop), mobile menu and footer (`components/MarketSelector.jsx`); changing it reloads.
  The server prices everything in that currency: product lists/detail, search, wishlist, bag, recommendations,
  bag offer + "Add X more" prompt, coupons (flat value, minimum, cap), scratch cards, checkout, AI assistant (catalogue
  and policies per currency/country). Thresholds and fixed amounts are converted then tidied (nearest 50/10/1).
  Price-on-request bags stay unbuyable. SSR/JSON-LD for crawlers stays INR.
- **Checkout & orders**: deliveries to India are always INR (GST, COD, Shiprocket unchanged); deliveries abroad are
  charged in the shopper's currency, 0% GST, COD off, zone shipping rate/free level/estimate, DDU duties note.
  `orders.fx_rate` stores ₹ per unit at order time. Razorpay order/refund amounts in the currency's minor units;
  fake gateway and test window show the currency. Countries outside every enabled zone can browse; checkout shows
  "We don't ship to X yet" and placing is refused.
- **Shipping zones**: India (fee in Store settings) + Gulf, UK, Europe, North America, Asia-Pacific (on) and Rest of
  world (off) — suggested INR rates, editable. International orders: Shiprocket is blocked, ship manually (courier
  list offers DHL/FedEx/UPS/Aramex). Shipping page lists the zones in the shopper's currency.
- **Export invoice**: "TAX INVOICE - EXPORT", place of supply outside India, currency + exchange rate, INR
  equivalent, LUT/bond ARN, IEC, IGST 0%, amount in words in the currency, declaration (default "Supply meant for
  export under LUT without payment of IGST"; Store settings → Export invoices).
- **Addresses & phones**: migration `0007-international` (backup `backups/divelora-2026-12-23T11-18-07.json` first):
  `customer_addresses.country` (default IN), `state` 80 chars nullable, `pincode` 12 chars nullable. Full country list,
  Indian state dropdown / free text elsewhere, postcode validated per country (optional where none exist), phone
  with dial-code picker stored E.164 (`shop/PhoneInput.jsx`). Phone OTP sign-in stays +91 only (MSG91) — shoppers
  abroad use email/password or Google; the UI says so.
- **Admin reporting**: order list/detail/returns/toasts/CRM contact show the order currency (+ ≈ INR); sales summary,
  CRM lifetime value, world-map revenue and coupon "discount given" are in INR at the stored rate.

### Verified (API against the dev server, fake gateway; temporary products, coupons, customer — all removed,
counters and settings restored)
USD price $350 for ₹30,000 (rate 86, nearest 5); EUR override €299 with "was" €360; GBP search/bag prices; overrides
not exposed; price-on-request refused. INR order to Mumbai: ₹55,000 → 20% bag offer beats ₹1,500 code → ₹44,000,
GST 18% (CGST/SGST on invoice), 4,400,000 paise. USD order to New York: $350 − $17 code + $47 shipping = $380, 0% GST,
COD refused, 38,000 cents USD, redemption stored ₹1,462, map revenue ₹32,680. EUR order to Berlin: €609 − €121.80
offer + €41 = €528.20 (offer note shown), 52,820 cents. Brazil (zone off) refused. USD shopper → Indian address
quoted in INR with GST. Export invoices checked (wording, LUT, rate, INR equivalent, words). Partial USD refund
message, INR revenue SQL. `oxlint` clean, `vite build` passes. Headless screenshot of the Shipping page.

### Not verified
Real Razorpay international payments (no keys; must be activated on the Razorpay account), admin pages with a
staff session, the country selector / address form / checkout in a real browser, emails (no SMTP), the AI
assistant against the API.

## 2026-12-23 — Modern names, studio packshots, featured section polish

- **Renamed** the 16 bags (Daisy, Demi, Vela, Remi, Dusk, Atlas, Noir, Opal ×2, Halo, Muse, Tide, Fauve, Juno, Gambit, Flora); descriptions, image-library alts, showcase and popup updated (`product-import/rename-refs.mjs`).
- **Studio packshots**: each colour's cut-out on one warm ground (#f2efea) with a soft contact shadow, 4:5, prepended as the first photo of every colour (`product-import/studio/`, `apply-studio.mjs`); original photos follow (hover = original).
- **Cards**: frames are 4:5 on the same ground (no blurred fill); colour dots show real colours (two-tone = split dot) and are buttons that switch the card to that colour's photos and link to `?colour=`; info laid out as name / colours + dots / price. Photo hover swap only on the photo.
- **Featured section** → "The Season's Edit" (Bodoni heading), short tab label for small leather goods, "Discover all" button following the active tab.
- Shop filter tabs and the menu hide empty categories.

## 2026-12-23 — Blank page after sign-in

- Cause: in development the site loads its settings and page content once at start-up (3 s timeout, no retry). If the API was restarting or the database slow, the shop rendered with no content (white page, white header text).
- `loadSiteConfig()` now retries 5 times (8 s each); if it still fails, `Unavailable.jsx` shows "We'll be right back" and reloads automatically when `/api/health` answers. (Production inlines the config, so this mostly affects development.)
- `inert` passed as a boolean (React 19) in ChatWidget and ReviewsPanel.

## 2026-12-23 — Lora chat: guided concierge, AI tools, page awareness

- **Guided mode (no AI key needed):** `server/src/services/concierge.js` answers from the live catalogue and store settings: bag finder (category, colour families, exact colour names, budget, bag names), "this bag" questions on product pages (colours, size, price), similar bags, what's new, delivery by country (shipping zones), returns, payment, leather care, order tracking (latest 3 orders), and handover to a Client Advisor. When nothing matches every wish it says so and shows the closest bags. Price-on-request bags are never excluded by a budget, and their price is never stated.
- **Route** (`server/src/routes/assistant.js`): without Claude credentials the chat now answers in guided mode instead of "offline". If the AI errors, the guided answer replaces it. History reports `mode: "ai" | "guided"`. The request accepts `context` (page path, product slug, colour). Off a product page, "this bag" means the one bag Lora last described.
- **AI mode** (`server/src/services/assistant.js`): page context in the per-customer system block; `[[product:slug:Colour]]` and `[[chips:A|B|C]]` tokens; two tools, `check_delivery` (zones and charges in the shopper's currency) and `request_client_advisor` (creates a CRM lead or enquiry with the chat summary, at most once an hour per customer); a manual streaming tool loop (max 4 rounds, refusal and max_tokens checked before running tools, inputs validated). Not yet run against the live API: there are no credentials.
- **Panel:** suggested replies under the latest answer, bag cards show the suggested colour and open the product on it, three cards across, scrolls to the bottom after photos load, header and footnote change by mode. New `src/lib/chatContext.js`; product pages send the bag and colour on screen and have an "Ask Lora about this bag" button that opens the chat with the question.
- **Dev:** `vite.config.js` no longer watches `server/`, `product-import/`, `dist/` or `backups/`. Vite was crashing on Windows (0xC0000409) after server edits.

## 2026-12-23 — Season's Edit: opening tile, intro, counts, counter

- **Opening tile** (`StoryTile` in `src/components/ProductSlider.jsx`): a colour block (default #8c1c2b) that opens the slider on the "All" tab, with eyebrow, Bodoni title, text, button and up to 6 cut-out bags that take turns every 3.8 s (paused on hover or focus, off-screen, or for reduced motion). Each bag links to its product in that colour. It is 2 cards wide on desktop and 1 card wide with the bag above the copy at 1100 px and below; the text is hidden on phones.
- **Also new:** an intro line under the heading, product counts on the category tabs, and a "01–04 / 12" counter beside the arrows. Arrows step by product cards, not by the wider tile.
- **Content:** `featuredProducts` sections accept `intro` and `story` (validated in `server/src/services/content.js`; `bagItems()` and `hex()` are now shared with the category showcase). Live homepage set by `product-import/season-edit.mjs`: "In focus" · "Colour, carried lightly." · Juno Ivory, Fauve Gold Leopard, Juno Cognac. Backup taken first.
- **Admin:** Website → Pages → the slider section has "Intro line" and an "Opening tile" group (on/off, colour, copy, button, bags). The bag picker is shared with the category showcase (`BagList`, `useProductChoices`). Not checked in the browser: no staff login is available.

## 2026-12-23 — Preview admin account

- Added a separate staff account `preview-owner` (role owner) with `product-import/create-admin.mjs`, so the owner can open the admin without resetting the existing `admin` / `owner` / `manager` / `sales` passwords. The password was given in chat, not stored here. Change it under My account, or deactivate the account in Team, before launch.
- Checked with it: the Home page editor shows the new Season's Edit fields (intro line, opening tile, bag list) with the live values.

## 2026-12-24 — Season's Edit: name-only cards and reveal effects

- `ProductCard` has a `details` prop. The homepage slider passes `details={false}` and `quickAdd={false}`: only the bag name shows (no colour count, dots, rating or "Price on request"), so the cards line up. A "Discover" label slides up over the photo on hover (hidden on touch screens). Shop grids are unchanged.
- **Reveal** when the section scrolls into view (IntersectionObserver adds `.is-inview`), and again on each tab change:
  - Photos open like a curtain from the bottom while the bag settles from a slight zoom, card after card.
  - Names, stickers and hearts rise in after them.
  - The opening tile wipes in from the left.
  - Each heading word rises out of a mask, followed by the intro and the tabs.
- **Hover:** a slower 6% photo zoom and an underline that draws under the name. Everything is turned off for reduced motion.

## 2026-12-24 — No small headings ("eyebrows") on the website

- At the owner's request, the small uppercase lines above headings no longer render anywhere on the storefront: the hero and banners, the category showcase, the Season's Edit and its opening tile, editorial and product sections, the shop page intro, the product page category, the welcome pop-up (and its "…, first name" greeting), the sign-in screen, contact, policy, account, bag, order confirmation, 404, search and the enquiry form's "Thank you".
- The matching "Small heading" / "Eyebrow" fields were removed from Admin (page sections, shop page, banners, pop-up). Old values stay in the saved content but aren't shown. The staff login page is unchanged.

## 2026-12-24 — Season's Edit header, maison style

- Removed the intro line (the live text was cleared and the admin field removed) and the product counts on the tabs.
- New header: a large left-aligned Bodoni title (up to 4.4rem, tight leading) with the category links on the right in sentence case and soft grey. The links rest on a fine rule kept inside the page margins, and the active link's 2px underline sits on that rule. Up to 1100px the links go under the title; on phones they scroll sideways. Less space above the section (72px, 52px on phones).

## 2026-12-24 — Product page: maison layout and zoom viewer

- **Gallery** (`src/pages/pdp/ProductGallery.jsx`): a tall photo stack on desktop (the first photo full width, the rest in pairs, an odd last one full width) beside the sticky details panel. Photos fade up in turn and have a hover zoom with a magnifier badge. Up to 900px it becomes a full-bleed swipe row with a "1 / 5" counter and progress line. The colour's own photos are shown, and the row resets on a colour change.
- **Zoom viewer** (`src/pages/pdp/ZoomViewer.jsx`): full screen on the studio ground. Zoom in and out from 100% to 400% with − / + buttons, the mouse wheel (zooming around the cursor), a double click or a pinch; drag to pan, clamped to the photo's edges; Reset. Thumbnails down the left, prev/next arrows, a "1 / 5" count and swipe between photos. Keys: Esc, ←/→, + / −, 0. Page scroll is locked while it's open. Tested: 200% then pan, then zoom out to 150%, then Esc closes it.
- **Details panel:** the name in light sans with a heart beside it (the "Save" button is hidden). Rating and like underneath, then the price, colour swatches made from each colour's own photo, and the stock line. One black primary button ("Enquire about this bag" for price on request, "Add to bag" otherwise), "Ask Lora" outlined, and WhatsApp as an underlined text link. The description, details and style number moved into "Product details", which is open by default. Then come "Materials & care", "Size" and "Delivery & returns" (links to the shipping and returns policies). Section titles are in sentence case.

## 2026-12-24 — Product page: full-screen stage view

- New `src/pages/pdp/ProductStage.jsx/.css`: the product page opens on a full-screen photo with the header transparent over it. The background tone is sampled from the photo's corner and finished with a soft vignette.
- Bottom-centre pill: name and price (scrolls only when too long), plus a call button that opens the enquiry. Clicking the pill scrolls to the details.
- Bottom right: up to 6 thumbnails (+N opens the zoom viewer), previous/next arrows set clear of the chat bubble, and ←/→ keys. On phones: swipe and dots.
- Clicking the photo opens the zoom viewer (100–400%).
- Navbar is transparent at the top of `/product/*` pages.

## 2026-12-24 — The Season's Edit: living gallery

- **Pinned gallery (laptops/desktops ≥1101×680, mouse, motion allowed):** the section holds the screen while scrolling down glides the row sideways, 1:1 with eased inertia. Arrows, drag, sideways trackpad swipes and ←/→ keys all move the page scroll, so everything stays in step. Choosing a tab mid-gallery returns to the start. Touch screens, small windows and reduced-motion users keep the swipe row.
- **Colour ground:** the section background shifts to a soft tint of the bag in focus (the one nearest the centre, or the one under the pointer) over 1.4 s. The opening tile tints with its accent.
- **Parallax:** each photo drifts inside its frame as the row moves.
- **Focus:** hovering a bag steps the others back (faded, desaturated).
- **Cursor disc:** "Drag" over the row, "View" over a photo, a small dot over buttons. Mouse only.
- Files: `src/components/ProductSlider.jsx` (`usePinnable`, `tintOf`, motion loop in `Track`) and the "living gallery" block at the end of `ProductSlider.css`. The previous versions are in `backups/manual/`.
