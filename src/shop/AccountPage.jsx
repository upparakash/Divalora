import { useEffect, useRef, useState } from "react";
import GiftCard from "./GiftCard.jsx";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import Seo from "../components/Seo.jsx";
import { accountApi } from "../lib/accountApi.js";
import { siteConfigAuth } from "../lib/siteConfig.js";
import { trackEvent } from "../lib/analytics.js";
import { useShop } from "./ShopContext.js";
import AddressBook from "./AddressBook.jsx";
import { formatPhone } from "./format.js";
import "./account.css";

export default function AccountPage() {
  const shop = useShop();
  if (shop.customer === undefined) return <div className="shop-page container" aria-busy="true" />;
  return shop.customer ? <AccountOverview /> : <SignIn />;
}

// ---- Signed out -----------------------------------------------------------------

function SignIn() {
  const auth = siteConfigAuth();
  const [params] = useSearchParams();
  const [mode, setMode] = useState(params.get("mode") === "register" ? "register" : "signin");
  const [method, setMethod] = useState(auth.phone ? "phone" : "email");

  return (
    <div className="shop-page container account">
      <Seo title={mode === "register" ? "Create Account" : "Sign In"} noindex />
      <div className="account__auth">
        <h1 className="shop-page__title">{mode === "register" ? "Create your account" : "Welcome to DIVELORA"}</h1>
        <p className="shop-page__sub">Save your wishlist and bag across devices, keep your addresses, and order faster.</p>

        {auth.google && <GoogleButton clientId={auth.google} />}
        {auth.google && <div className="account__or">or</div>}

        {auth.phone && mode === "signin" && (
          <div className="account__methods" role="tablist">
            <button role="tab" aria-selected={method === "phone"} className={method === "phone" ? "is-active" : ""} onClick={() => setMethod("phone")}>
              Mobile number
            </button>
            <button role="tab" aria-selected={method === "email"} className={method === "email" ? "is-active" : ""} onClick={() => setMethod("email")}>
              Email
            </button>
          </div>
        )}

        {mode === "register" ? <RegisterForm /> : method === "phone" && auth.phone ? <PhoneForm /> : <EmailSignInForm />}

        <p className="account__switch">
          {mode === "register" ? (
            <>
              Already have an account?{" "}
              <button className="shop-link" onClick={() => setMode("signin")}>
                Sign in
              </button>
            </>
          ) : (
            <>
              New to DIVELORA?{" "}
              <button className="shop-link" onClick={() => setMode("register")}>
                Create an account
              </button>
            </>
          )}
        </p>
      </div>
    </div>
  );
}

function useSignedIn() {
  const shop = useShop();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  return async (customer, method) => {
    trackEvent("login", { method });
    await shop.signedIn(customer);
    const next = params.get("next");
    if (next && next.startsWith("/") && !next.startsWith("//")) navigate(next);
  };
}

function EmailSignInForm() {
  const done = useSignedIn();
  const [form, setForm] = useState({ email: "", password: "" });
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [forgot, setForgot] = useState(false);
  const [sent, setSent] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      if (forgot) {
        await accountApi.forgotPassword(form.email);
        setSent(true);
      } else {
        await done(await accountApi.login(form.email, form.password), "email");
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  if (sent) {
    return (
      <p className="shop-success" role="status">
        If an account exists for {form.email}, we've emailed a link to reset your password. It works for one hour.
      </p>
    );
  }

  return (
    <form className="shop-form" onSubmit={submit}>
      <div className="shop-field">
        <label htmlFor="si-email">Email</label>
        <input id="si-email" type="email" autoComplete="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
      </div>
      {!forgot && (
        <div className="shop-field">
          <label htmlFor="si-password">Password</label>
          <input id="si-password" type="password" autoComplete="current-password" required value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
        </div>
      )}
      {error && <p className="shop-error" role="alert">{error}</p>}
      <button className="btn-gold" type="submit" disabled={busy}>
        {busy ? "Please wait…" : forgot ? "Email me a reset link" : "Sign In"}
      </button>
      <button type="button" className="shop-link account__forgot" onClick={() => { setForgot(!forgot); setError(null); }}>
        {forgot ? "Back to sign in" : "Forgot your password?"}
      </button>
    </form>
  );
}

function RegisterForm() {
  const done = useSignedIn();
  const [form, setForm] = useState({ name: "", email: "", password: "" });
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const c = await accountApi.register(form);
      trackEvent("sign_up", { method: "email" });
      await done(c, "email");
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="shop-form" onSubmit={submit}>
      <div className="shop-field">
        <label htmlFor="rg-name">Full name</label>
        <input id="rg-name" autoComplete="name" required maxLength={120} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
      </div>
      <div className="shop-field">
        <label htmlFor="rg-email">Email</label>
        <input id="rg-email" type="email" autoComplete="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
      </div>
      <div className="shop-field">
        <label htmlFor="rg-password">Password</label>
        <input id="rg-password" type="password" autoComplete="new-password" required minLength={8} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
        <span className="shop-hint">At least 8 characters.</span>
      </div>
      {error && <p className="shop-error" role="alert">{error}</p>}
      <button className="btn-gold" type="submit" disabled={busy}>
        {busy ? "Creating…" : "Create Account"}
      </button>
      <p className="shop-hint">
        By creating an account you agree to our <Link to="/policies/terms">Terms</Link> and <Link to="/policies/privacy">Privacy Policy</Link>.
      </p>
    </form>
  );
}

export function PhoneForm() {
  const done = useSignedIn();
  const [step, setStep] = useState("phone"); // phone | code
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [needsName, setNeedsName] = useState(false);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (!cooldown) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  async function send(e) {
    e?.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const r = await accountApi.sendOtp(phone);
      setNeedsName(r.isNew);
      setStep("code");
      setCooldown(30);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function verify(e) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const c = await accountApi.verifyOtp({ phone, code, name: needsName ? name : undefined });
      if (needsName) trackEvent("sign_up", { method: "phone" });
      await done(c, "phone");
    } catch (err) {
      if (err.needsName) setNeedsName(true);
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  if (step === "phone") {
    return (
      <form className="shop-form" onSubmit={send}>
        <div className="shop-field">
          <label htmlFor="ph-phone">Indian mobile number (+91)</label>
          <input id="ph-phone" type="tel" inputMode="tel" autoComplete="tel" placeholder="+91" required value={phone} onChange={(e) => setPhone(e.target.value)} />
          <span className="shop-hint">We'll text you a 6-digit code. New here? This creates your account. Outside India? Continue with your email or Google.</span>
        </div>
        {error && <p className="shop-error" role="alert">{error}</p>}
        <button className="btn-gold" type="submit" disabled={busy}>
          {busy ? "Sending…" : "Send Code"}
        </button>
      </form>
    );
  }

  return (
    <form className="shop-form" onSubmit={verify}>
      <p className="shop-hint">
        Code sent to {phone}.{" "}
        <button type="button" className="shop-link" onClick={() => { setStep("phone"); setCode(""); setError(null); }}>
          Change number
        </button>
      </p>
      <div className="shop-field">
        <label htmlFor="ph-code">6-digit code</label>
        <input
          id="ph-code"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9]{6}"
          maxLength={6}
          required
          autoFocus
          className="account__code"
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
        />
      </div>
      {needsName && (
        <div className="shop-field">
          <label htmlFor="ph-name">Your name</label>
          <input id="ph-name" autoComplete="name" required maxLength={120} value={name} onChange={(e) => setName(e.target.value)} />
        </div>
      )}
      {error && <p className="shop-error" role="alert">{error}</p>}
      <button className="btn-gold" type="submit" disabled={busy || code.length !== 6}>
        {busy ? "Checking…" : needsName ? "Create Account" : "Sign In"}
      </button>
      <button type="button" className="shop-link account__forgot" disabled={cooldown > 0 || busy} onClick={send}>
        {cooldown > 0 ? `Resend code in ${cooldown}s` : "Resend code"}
      </button>
    </form>
  );
}

// Google's own button (Google Identity Services). Loaded only when a client ID is configured.
export function GoogleButton({ clientId }) {
  const done = useSignedIn();
  const ref = useRef(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    let cancelled = false;
    function init() {
      if (cancelled || !window.google?.accounts?.id || !ref.current) return;
      window.google.accounts.id.initialize({
        client_id: clientId,
        callback: async ({ credential }) => {
          try {
            await done(await accountApi.google(credential), "google");
          } catch (err) {
            setError(err.message);
          }
        },
      });
      window.google.accounts.id.renderButton(ref.current, { theme: "outline", size: "large", width: 360, text: "continue_with", shape: "rectangular" });
    }
    if (window.google?.accounts?.id) init();
    else {
      let script = document.querySelector('script[src="https://accounts.google.com/gsi/client"]');
      if (!script) {
        script = document.createElement("script");
        script.src = "https://accounts.google.com/gsi/client";
        script.async = true;
        document.head.appendChild(script);
      }
      script.addEventListener("load", init);
    }
    return () => {
      cancelled = true;
    };
  }, [clientId]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="account__google">
      <div ref={ref} />
      {error && <p className="shop-error" role="alert">{error}</p>}
    </div>
  );
}

// ---- Signed in ----------------------------------------------------------------------

function AccountOverview() {
  const shop = useShop();
  const c = shop.customer;
  const firstName = c.name?.split(" ")[0] || "";

  return (
    <div className="shop-page container account">
      <Seo title="Your Account" noindex />
      <div className="account__head">
        <div>
          <h1 className="shop-page__title">Hello{firstName ? `, ${firstName}` : ""}</h1>
        </div>
        <button className="btn-outline" onClick={shop.signOut}>
          Sign Out
        </button>
      </div>

      <div className="account__quick">
        <Link to="/account/orders" className="account__tile">
          <strong>Orders</strong>
          <span>Track, return, invoices</span>
        </Link>
        <Link to="/wishlist" className="account__tile">
          <strong>Wishlist</strong>
          <span>{shop.wishlistIds.size} saved</span>
        </Link>
        <button className="account__tile" onClick={() => shop.setBagOpen(true)}>
          <strong>Bag</strong>
          <span>
            {shop.bag.count} item{shop.bag.count === 1 ? "" : "s"}
          </span>
        </button>
        <Link to="/contact" className="account__tile">
          <strong>Client Services</strong>
          <span>We're here to help</span>
        </Link>
      </div>

      <GiftCard className="account__gift" />

      <div className="account__grid">
        <section className="account__section">
          <h2>Profile</h2>
          <ProfileForm />
        </section>
        <section className="account__section">
          <h2>Addresses</h2>
          <AddressBook />
        </section>
        <section className="account__section">
          <h2>{c.hasPassword ? "Change password" : "Set a password"}</h2>
          <PasswordForm />
        </section>
      </div>
    </div>
  );
}

function ProfileForm() {
  const shop = useShop();
  const c = shop.customer;
  const [form, setForm] = useState({ name: c.name || "", email: c.email || "" });
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  const dirty = form.name !== (c.name || "") || form.email !== (c.email || "");

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      shop.setCustomer(await accountApi.updateMe(c.hasGoogle ? { name: form.name } : form));
      setMsg({ ok: true, text: "Saved." });
    } catch (err) {
      setMsg({ ok: false, text: err.message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="shop-form" onSubmit={submit}>
      <div className="shop-field">
        <label htmlFor="pf-name">Full name</label>
        <input id="pf-name" required maxLength={120} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
      </div>
      <div className="shop-field">
        <label htmlFor="pf-email">Email</label>
        <input id="pf-email" type="email" value={form.email} disabled={c.hasGoogle} onChange={(e) => setForm({ ...form, email: e.target.value })} />
        {c.hasGoogle && <span className="shop-hint">Linked to your Google account.</span>}
      </div>
      <div className="shop-field">
        <label>Mobile</label>
        <p className="account__static">{c.phone ? `${formatPhone(c.phone)}${c.phoneVerified ? " · verified" : ""}` : "Not added"}</p>
      </div>
      {msg && <p className={msg.ok ? "shop-success" : "shop-error"}>{msg.text}</p>}
      <button className="btn-outline" type="submit" disabled={busy || !dirty}>
        Save Changes
      </button>
    </form>
  );
}

function PasswordForm() {
  const shop = useShop();
  const c = shop.customer;
  const [form, setForm] = useState({ current: "", next: "" });
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);

  if (!c.email) return <p className="shop-hint">Add an email address to your profile to sign in with a password.</p>;

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      await accountApi.changePassword(form.current, form.next);
      shop.setCustomer({ ...c, hasPassword: true });
      setForm({ current: "", next: "" });
      setMsg({ ok: true, text: "Password updated. Other devices have been signed out." });
    } catch (err) {
      setMsg({ ok: false, text: err.message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="shop-form" onSubmit={submit}>
      {c.hasPassword && (
        <div className="shop-field">
          <label htmlFor="pw-current">Current password</label>
          <input id="pw-current" type="password" autoComplete="current-password" required value={form.current} onChange={(e) => setForm({ ...form, current: e.target.value })} />
        </div>
      )}
      <div className="shop-field">
        <label htmlFor="pw-next">New password</label>
        <input id="pw-next" type="password" autoComplete="new-password" minLength={8} required value={form.next} onChange={(e) => setForm({ ...form, next: e.target.value })} />
        <span className="shop-hint">At least 8 characters.</span>
      </div>
      {msg && <p className={msg.ok ? "shop-success" : "shop-error"}>{msg.text}</p>}
      <button className="btn-outline" type="submit" disabled={busy}>
        {c.hasPassword ? "Update Password" : "Set Password"}
      </button>
    </form>
  );
}
