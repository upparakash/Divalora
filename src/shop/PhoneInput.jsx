import { useEffect, useState } from "react";
import { COUNTRIES, country as countryInfo, dialCountry } from "../lib/countries.js";

// International phone number: dial-code picker + the local number. Reports
// "+<dial><digits>" (E.164) to onChange; the server checks it again.
function split(value, fallbackCountry) {
  const v = String(value || "").trim();
  if (v.startsWith("+")) {
    const d = dialCountry(v);
    if (d) return { code: d.code, number: v.replace(/\D/g, "").slice(d.dial.length) };
  }
  return { code: fallbackCountry || "IN", number: v.replace(/[^\d\s-]/g, "") };
}

export default function PhoneInput({ id, value, onChange, country = "IN", required, label = "Phone" }) {
  const [parts, setParts] = useState(() => split(value, country));

  // Follow the address country until the shopper picks a dial code themselves.
  const [touched, setTouched] = useState(false);
  useEffect(() => {
    if (!touched && !String(value || "").startsWith("+")) setParts((p) => ({ ...p, code: country }));
  }, [country]); // eslint-disable-line react-hooks/exhaustive-deps

  function emit(next) {
    setParts(next);
    const dial = countryInfo(next.code)?.dial || "";
    const digits = next.number.replace(/\D/g, "");
    onChange(digits ? `+${dial} ${next.number.trim()}` : "");
  }

  return (
    <div className="shop-field phone-input">
      <label htmlFor={id}>{label}</label>
      <div className="phone-input__row">
        <select
          aria-label="Country dial code"
          className="phone-input__dial"
          value={parts.code}
          onChange={(e) => {
            setTouched(true);
            emit({ ...parts, code: e.target.value });
          }}
        >
          {COUNTRIES.map((c) => (
            <option key={c.code} value={c.code}>
              {c.name} (+{c.dial})
            </option>
          ))}
        </select>
        <input
          id={id}
          type="tel"
          autoComplete="tel-national"
          inputMode="tel"
          required={required}
          value={parts.number}
          onChange={(e) => emit({ ...parts, number: e.target.value.replace(/[^\d\s-]/g, "").slice(0, 18) })}
        />
      </div>
    </div>
  );
}
