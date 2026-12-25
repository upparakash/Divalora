import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import Seo from "../components/Seo.jsx";
import { accountApi } from "../lib/accountApi.js";
import { useShop } from "./ShopContext.js";

export default function ResetPasswordPage() {
  const [params] = useSearchParams();
  const token = params.get("token");
  const shop = useShop();
  const navigate = useNavigate();
  const [password, setPassword] = useState("");
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await shop.signedIn(await accountApi.resetPassword(token, password));
      navigate("/account");
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <div className="shop-page container account">
      <Seo title="Reset Password" noindex />
      <div className="account__auth">
        <h1 className="shop-page__title">Choose a new password</h1>
        {!token ? (
          <p className="shop-error">
            This link is incomplete. <Link to="/account">Request a new one</Link>.
          </p>
        ) : (
          <form className="shop-form" onSubmit={submit}>
            <div className="shop-field">
              <label htmlFor="rp-password">New password</label>
              <input id="rp-password" type="password" autoComplete="new-password" minLength={8} required autoFocus value={password} onChange={(e) => setPassword(e.target.value)} />
              <span className="shop-hint">At least 8 characters.</span>
            </div>
            {error && (
              <p className="shop-error" role="alert">
                {error} <Link to="/account">Back to sign in</Link>
              </p>
            )}
            <button className="btn-gold" type="submit" disabled={busy}>
              {busy ? "Saving…" : "Save & Sign In"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
