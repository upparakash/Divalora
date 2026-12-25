import { lazy, Suspense, useEffect, useRef } from "react";
import { Routes, Route, useLocation, useNavigate } from "react-router-dom";
import Navbar from "./components/Navbar.jsx";
import AnnouncementBar from "./components/AnnouncementBar.jsx";
import Footer from "./components/Footer.jsx";
import PageLoader from "./components/PageLoader.jsx";
import WhatsAppButton from "./components/WhatsAppButton.jsx";
import CookieConsent from "./components/CookieConsent.jsx";
import ShopProvider from "./shop/ShopProvider.jsx";
import BagDrawer from "./shop/BagDrawer.jsx";
import ShopNotice from "./shop/ShopNotice.jsx";
import { useShop } from "./shop/ShopContext.js";
import "./shop/shop.css";

const Home = lazy(() => import("./pages/Home.jsx"));
const Handbags = lazy(() => import("./pages/Handbags.jsx"));
const ProductDetail = lazy(() => import("./pages/ProductDetail.jsx"));
const Search = lazy(() => import("./pages/Search.jsx"));
const About = lazy(() => import("./pages/About.jsx"));
const Contact = lazy(() => import("./pages/Contact.jsx"));
const Policy = lazy(() => import("./pages/Policy.jsx"));
const Account = lazy(() => import("./shop/AccountPage.jsx"));
const ResetPassword = lazy(() => import("./shop/ResetPasswordPage.jsx"));
const Wishlist = lazy(() => import("./shop/WishlistPage.jsx"));
const Bag = lazy(() => import("./shop/BagPage.jsx"));
const Checkout = lazy(() => import("./shop/CheckoutPage.jsx"));
const Orders = lazy(() => import("./shop/OrdersPage.jsx"));
const OrderDetail = lazy(() => import("./shop/OrderPage.jsx"));
const NotFound = lazy(() => import("./pages/NotFound.jsx"));
const SignInGate = lazy(() => import("./shop/SignInGate.jsx"));
const WelcomePopup = lazy(() => import("./components/WelcomePopup.jsx"));
const ChatWidget = lazy(() => import("./components/chat/ChatWidget.jsx"));

// Pages a signed-out visitor may still open: the legal pages (linked from
// sign-up and the cookie banner) and the password-reset link from email.
const OPEN_PATHS = [/^\/policies\//, /^\/faq$/, /^\/account\/reset$/];

export default function StorefrontLayout() {
  return (
    <ShopProvider>
      <Gate />
    </ShopProvider>
  );
}

// Everyone signs in before browsing the shop; after signing in they land
// on the homepage.
function Gate() {
  const shop = useShop();
  const location = useLocation();
  const navigate = useNavigate();
  const wasGated = useRef(false);
  const open = OPEN_PATHS.some((re) => re.test(location.pathname));
  const gated = shop.customer === null && !open;

  useEffect(() => {
    if (gated) wasGated.current = true;
    else if (shop.customer && wasGated.current) {
      wasGated.current = false;
      navigate("/", { replace: true });
      window.scrollTo(0, 0);
    }
  }, [gated, shop.customer, navigate]);

  if (shop.customer === undefined && !open) return <div className="signin-wait" aria-busy="true">DIVELORA</div>;
  if (gated) {
    return (
      <Suspense fallback={<div className="signin-wait" aria-busy="true">DIVELORA</div>}>
        <SignInGate />
        <CookieConsent />
      </Suspense>
    );
  }
  return <Storefront />;
}

function Storefront() {
  const location = useLocation();
  const shop = useShop();

  return (
    <>
      <a href="#main" className="skip-link">
        Skip to content
      </a>
      <AnnouncementBar />
      <Navbar />
      <main id="main">
        <Suspense fallback={<PageLoader />}>
          <div key={location.pathname} className="page-fade-in">
            <Routes>
              <Route path="/" element={<Home />} />
              <Route path="/handbags" element={<Handbags />} />
              <Route path="/handbags/:categorySlug" element={<Handbags />} />
              <Route path="/product/:slug" element={<ProductDetail />} />
              <Route path="/search" element={<Search />} />
              <Route path="/about" element={<About />} />
              <Route path="/contact" element={<Contact />} />
              <Route path="/faq" element={<Policy slug="faq" />} />
              <Route path="/policies/:slug" element={<Policy />} />
              <Route path="/account" element={<Account />} />
              <Route path="/account/reset" element={<ResetPassword />} />
              <Route path="/wishlist" element={<Wishlist />} />
              <Route path="/bag" element={<Bag />} />
              <Route path="/checkout" element={<Checkout />} />
              <Route path="/account/orders" element={<Orders />} />
              <Route path="/account/orders/:number" element={<OrderDetail />} />
              <Route path="*" element={<NotFound />} />
            </Routes>
          </div>
        </Suspense>
      </main>
      <Footer />
      <WhatsAppButton />
      <CookieConsent />
      <BagDrawer />
      <ShopNotice />
      {shop.customer && (
        <Suspense fallback={null}>
          <WelcomePopup />
          <ChatWidget />
        </Suspense>
      )}
    </>
  );
}
