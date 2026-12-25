import { useState } from "react";
import { Link } from "react-router-dom";
import Seo from "../components/Seo.jsx";
import { accountApi } from "../lib/accountApi.js";
import { siteConfigAuth, siteContent } from "../lib/siteConfig.js";
import { contentImage } from "../lib/contentImage.js";
import { trackEvent } from "../lib/analytics.js";
import { useShop } from "./ShopContext.js";
import { GoogleButton, PhoneForm } from "./AccountPage.jsx";
import "./signin.css";

// The whole shop sits behind this page: visitors sign in or create an
// account first, then land on the homepage. Email-first, like the big
// fashion houses' client accounts: type your email, then either enter your
// password or create your account on the next step.

const BENEFITS = [
  ["Track", "Follow your orders, returns and invoices"],
  ["Save", "Keep the pieces you love in your wishlist, on every device"],
  ["Gift", "Receive private offers and your welcome gift"],
  ["Ease", "Check out faster with saved delivery addresses"],
];

export default function SignInGate() {
  const auth = siteConfigAuth();
  const hero = siteContent("page:home")?.sections?.find((s) => s.type === "hero");
  const art = contentImage(siteContent("popup")?.image?.src ? siteContent("popup").image : hero?.image);
  const [method, setMethod] = useState("email"); // email | phone

  return (
    <div className="signin">
      <Seo title="Sign In" description="Sign in or create your MY DIVELORA account to discover the collection." />
      <div className="signin__art" aria-hidden="true">
        {art.src && <img src={art.src} srcSet={art.srcSet} sizes="55vw" alt="" />}
        <div className="signin__art-veil" />
        <div className="signin__art-copy">
          <span className="signin__art-mark">DIVELORA</span>
          <p>Crafted rarity, carried daily.</p>
        </div>
      </div>

      <main className="signin__panel">
        <div className="signin__inner">
          <span className="signin__brand">DIVELORA</span>
          <h1 className="signin__title">Sign in or create an account</h1>
          <p className="signin__lead">Your account opens the full collection, your wishlist and bag on every device, and private offers.</p>

          {method === "email" ? <EmailFirst /> : <PhoneForm />}

          {(auth.google || auth.phone) && <div className="signin__or">or</div>}
          <div className="signin__alts">
            {auth.google && <GoogleButton clientId={auth.google} />}
            {auth.phone && (
              <button type="button" className="signin__alt" onClick={() => setMethod(method === "email" ? "phone" : "email")}>
                {method === "email" ? "Continue with Indian mobile number" : "Continue with email"}
              </button>
            )}
          </div>

          <section className="signin__benefits" aria-label="Your account benefits">
            <h2>With your account</h2>
            <ul>
              {BENEFITS.map(([k, v], i) => (
                <li key={k} style={{ animationDelay: `${0.25 + i * 0.08}s` }}>
                  <span className="signin__benefit-key">{k}</span>
                  {v}
                </li>
              ))}
            </ul>
          </section>

          <footer className="signin__foot">
            <Link to="/policies/privacy">Privacy Policy</Link>
            <Link to="/policies/terms">Terms</Link>
            <button type="button" className="signin__link" onClick={() => window.dispatchEvent(new CustomEvent("cookies:open"))}>
              Cookie preferences
            </button>
          </footer>
        </div>
      </main>
    </div>
  );
}

function EmailFirst() {
  const shop = useShop();
  const [step, setStep] = useState("email"); // email | password | register | forgot | sent | google
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [agree, setAgree] = useState(false);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  async function run(fn) {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  const done = async (customer, how) => {
    trackEvent("login", { method: how });
    await shop.signedIn(customer);
  };

  const back = () => {
    setStep("email");
    setPassword("");
    setError(null);
  };

  if (step === "email") {
    return (
      <form
        className="signin__form"
        onSubmit={(e) => {
          e.preventDefault();
          run(async () => {
            const r = await accountApi.lookup(email);
            setStep(!r.exists ? "register" : r.hasPassword ? "password" : "google");
          });
        }}
      >
        <Field id="sg-email" label="Email" type="email" autoComplete="email" value={email} onChange={setEmail} autoFocus required />
        {error && <p className="shop-error" role="alert">{error}</p>}
        <button className="signin__cta" type="submit" disabled={busy}>
          {busy ? "One moment…" : "Continue"}
        </button>
      </form>
    );
  }

  const who = (
    <p className="signin__who">
      <span>{email}</span>
      <button type="button" className="signin__link" onClick={back}>
        Edit
      </button>
    </p>
  );

  if (step === "google") {
    return (
      <div className="signin__form">
        {who}
        <p className="shop-hint">This account signs in with Google or a mobile code. Use one of the options below, or set a password with the reset link.</p>
        <button type="button" className="signin__alt" onClick={() => setStep("forgot")}>
          Email me a link to set a password
        </button>
      </div>
    );
  }

  if (step === "password") {
    return (
      <form className="signin__form" onSubmit={(e) => (e.preventDefault(), run(async () => done(await accountApi.login(email, password), "email")))}>
        <h2 className="signin__step">Welcome back</h2>
        {who}
        <Field id="sg-password" label="Password" type="password" autoComplete="current-password" value={password} onChange={setPassword} autoFocus required />
        {error && <p className="shop-error" role="alert">{error}</p>}
        <button className="signin__cta" type="submit" disabled={busy}>
          {busy ? "Signing in…" : "Sign In"}
        </button>
        <button type="button" className="signin__link signin__forgot" onClick={() => setStep("forgot")}>
          Forgot your password?
        </button>
      </form>
    );
  }

  if (step === "forgot" || step === "sent") {
    return step === "sent" ? (
      <div className="signin__form">
        {who}
        <p className="shop-success" role="status">
          If an account exists for this email, we've sent a link to set your password. It works for one hour.
        </p>
        <button type="button" className="signin__link" onClick={back}>
          Back to sign in
        </button>
      </div>
    ) : (
      <form className="signin__form" onSubmit={(e) => (e.preventDefault(), run(async () => (await accountApi.forgotPassword(email), setStep("sent"))))}>
        <h2 className="signin__step">Reset your password</h2>
        {who}
        {error && <p className="shop-error" role="alert">{error}</p>}
        <button className="signin__cta" type="submit" disabled={busy}>
          {busy ? "Sending…" : "Email Me a Reset Link"}
        </button>
        <button type="button" className="signin__link" onClick={back}>
          Back to sign in
        </button>
      </form>
    );
  }

  // register
  return (
    <form
      className="signin__form"
      onSubmit={(e) => {
        e.preventDefault();
        run(async () => {
          const c = await accountApi.register({ name, email, password });
          trackEvent("sign_up", { method: "email" });
          await done(c, "email");
        });
      }}
    >
      <h2 className="signin__step">Create your account</h2>
      {who}
      <Field id="sg-name" label="Full name" autoComplete="name" value={name} onChange={setName} autoFocus required maxLength={120} />
      <Field id="sg-new-password" label="Create a password" type="password" autoComplete="new-password" value={password} onChange={setPassword} required minLength={8} hint="At least 8 characters." />
      <label className="signin__check">
        <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} required />
        <span>
          I agree to the <Link to="/policies/terms">Terms</Link> and have read the <Link to="/policies/privacy">Privacy Policy</Link>.
        </span>
      </label>
      {error && <p className="shop-error" role="alert">{error}</p>}
      <button className="signin__cta" type="submit" disabled={busy || !agree}>
        {busy ? "Creating…" : "Create Account"}
      </button>
    </form>
  );
}

function Field({ id, label, onChange, hint, ...props }) {
  return (
    <div className="signin__field">
      <input id={id} placeholder=" " onChange={(e) => onChange(e.target.value)} {...props} />
      <label htmlFor={id}>{label}</label>
      {hint && <span className="shop-hint">{hint}</span>}
    </div>
  );
}
