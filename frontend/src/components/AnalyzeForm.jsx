// AnalyzeForm.jsx: feature 2. Enter a product (later the Chrome extension will read it from the page)
// and get the compatibility score with the reasons.
import { useState } from "react";
import { api } from "../api.js";
import ScoreCard from "./ScoreCard.jsx";

// Two ready-made examples so the demo works in one click.
const EXAMPLES = {
  phone: {
    title: "Redmi Note 13 Pro", brand: "Redmi", category: "phone", price: 23999, rating: 4.2,
    specs: { battery_mah: 5100, camera_mp: 200, display_type: "LCD", ram_gb: 8, storage_gb: 256 },
  },
  laptop: {
    title: "Dell Inspiron 14", brand: "Dell", category: "laptop", price: 62990, rating: 4.3,
    specs: { battery_hours: 9, ram_gb: 16, storage_gb: 512, display_type: "IPS", weight_kg: 1.54 },
  },
};

export default function AnalyzeForm({ userId, rules, onNeedPrefs }) {
  const [product, setProduct] = useState(EXAMPLES.phone);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const specKeys = Object.values(rules.rules[product.category] || {}).map((r) => r.spec);
  const set = (field, value) => setProduct({ ...product, [field]: value });
  const setSpec = (key, value) => setProduct({ ...product, specs: { ...product.specs, [key]: value } });

  async function check(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setResult(null);
    try {
      // Numbers typed into inputs arrive as strings; convert the ones that look numeric.
      const specs = Object.fromEntries(
        Object.entries(product.specs).map(([k, v]) => [k, v !== "" && !Number.isNaN(Number(v)) ? Number(v) : v])
      );
      setResult(await api.analyze(userId, { ...product, price: Number(product.price), rating: Number(product.rating), specs }));
    } catch (err) {
      setError(err.message);
      if (err.status === 404) onNeedPrefs?.();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid">
      <form className="card" onSubmit={check}>
        <h2>Should I buy this?</h2>
        <div className="row">
          <span className="muted small">Try an example:</span>
          {Object.keys(EXAMPLES).map((k) => (
            <button type="button" className="chip" key={k} onClick={() => { setProduct(EXAMPLES[k]); setResult(null); }}>
              {k}
            </button>
          ))}
        </div>
        <label>Product<input required value={product.title} onChange={(e) => set("title", e.target.value)} /></label>
        <div className="two">
          <label>Brand<input required value={product.brand} onChange={(e) => set("brand", e.target.value)} /></label>
          <label>
            Category
            <input
              required
              placeholder="phone, laptop, fashion..."
              value={product.category}
              onChange={(e) => set("category", e.target.value)}
            />
          </label>
        </div>
        <div className="two">
          <label>Price (₹)<input type="number" min="0" required value={product.price} onChange={(e) => set("price", e.target.value)} /></label>
          <label>Rating (0-5)<input type="number" min="0" max="5" step="0.1" value={product.rating} onChange={(e) => set("rating", e.target.value)} /></label>
        </div>
        <fieldset>
          <legend>Specs</legend>
          <div className="two">
            {specKeys.map((key) => (
              <label key={key}>
                {key.replace(/_/g, " ")}
                <input value={product.specs?.[key] ?? ""} onChange={(e) => setSpec(key, e.target.value)} />
              </label>
            ))}
          </div>
        </fieldset>
        {error && <p className="error">{error}</p>}
        <button className="primary" disabled={busy}>{busy ? "Checking…" : "Check compatibility"}</button>
      </form>

      {result && <ScoreCard result={result} title={product.title} />}
    </div>
  );
}
