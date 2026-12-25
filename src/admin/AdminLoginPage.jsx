import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import Logo from "../components/Logo.jsx";
import Seo from "../components/Seo.jsx";
import { login } from "../lib/adminApi.js";
import "./admin.css";

export default function AdminLoginPage({ onSuccess }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [capsLock, setCapsLock] = useState(false);
  const [error, setError] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const passwordRef = useRef(null);

  async function handleSubmit(e) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const user = await login(username, password);
      onSuccess(user);
    } catch (err) {
      // A 4xx carries a message written for the user; anything else (server
      // down, proxy 502, no network) doesn't, and isn't a wrong password.
      const unreachable = err instanceof TypeError || err.message.startsWith("Request failed");
      setError(unreachable ? "We couldn't reach the server. Please try again in a moment." : err.message);
      if (!unreachable) {
        setPassword("");
        passwordRef.current?.focus();
      }
    } finally {
      setSubmitting(false);
    }
  }

  function handlePasswordKey(e) {
    setCapsLock(e.getModifierState("CapsLock"));
  }

  return (
    <main className="login">
      <Seo title="Staff Sign In" noindex />

      <aside className="login__visual">
        <img className="login__photo" src="/editorial/galleria.jpg" alt="" />
        <Link to="/" className="login__brand" aria-label="DIVELORA home">
          <Logo tone="light" />
        </Link>
        <p className="login__tagline">Crafted rarity, carried daily.</p>
      </aside>

      <section className="login__panel">
        <form className="login__form page-fade-in" onSubmit={handleSubmit} aria-busy={submitting}>
          <span className="eyebrow login__eyebrow">Staff Access</span>
          <h1 className="login__title">Welcome back</h1>
          <p className="login__intro">Sign in to manage customers, the collection and banners.</p>

          {error && (
            <p className="login__error" role="alert">
              {error}
            </p>
          )}

          <div className="login__field">
            <label htmlFor="login-username">Username or email</label>
            <input
              id="login-username"
              name="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              autoComplete="username"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              autoFocus
              required
            />
          </div>

          <div className="login__field">
            <label htmlFor="login-password">Password</label>
            <div className="login__password">
              <input
                ref={passwordRef}
                id="login-password"
                name="password"
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                onKeyDown={handlePasswordKey}
                onKeyUp={handlePasswordKey}
                onBlur={() => setCapsLock(false)}
                autoComplete="current-password"
                aria-describedby={capsLock ? "login-caps" : undefined}
                required
              />
              <button
                type="button"
                className="login__toggle"
                onClick={() => setShowPassword((shown) => !shown)}
                aria-pressed={showPassword}
                aria-label="Show password"
              >
                {showPassword ? "Hide" : "Show"}
              </button>
            </div>
            {capsLock && (
              <p className="login__hint" id="login-caps">
                Caps Lock is on
              </p>
            )}
          </div>

          <button className="login__submit" type="submit" disabled={submitting}>
            {submitting ? "Signing in…" : "Sign In"}
          </button>

          <div className="login__footer">
            <span>Authorized staff only</span>
            <Link to="/">Back to the store</Link>
          </div>
        </form>
      </section>
    </main>
  );
}
