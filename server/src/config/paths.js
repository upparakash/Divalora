import { fileURLToPath } from "url";
import path from "path";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// server/src/config -> project root
export const PROJECT_ROOT = path.resolve(__dirname, "../../..");

// Static files Vite copies into the build; also the default local uploads dir.
export const PUBLIC_DIR = path.join(PROJECT_ROOT, "public");

// Built storefront (npm run build) — served by the API in production.
export const DIST_DIR = path.join(PROJECT_ROOT, "dist");

export const PUBLIC_PRODUCTS_DIR = path.join(PUBLIC_DIR, "products");
export const PUBLIC_BANNERS_DIR = path.join(PUBLIC_DIR, "banners");
