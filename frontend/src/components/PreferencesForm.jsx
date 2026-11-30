// PreferencesForm.jsx: feature 1. Budget, preferred brands and how much each feature matters (0-3).
import { useEffect, useState } from "react";
import { api } from "../api.js";

const LEVELS = ["Ignore", "A little", "A lot", "Most"];

export default function PreferencesForm({ userId, rules, onSaved }) {
  const [budgetMax, setBudgetMax] = useState("");
  const [brands, setBrands] = useState("");
  const [priorities, setPriorities] = useState({});
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");

  // Load saved preferences, if any.
  useEffect(() => {
    api.getPreferences(userId)
      .then((p) => {
        setBudgetMax(p.budgetMax);
        setBrands(p.preferredBrands.join(", "));
        setPriorities(p.priorities || {});
      })
      .catch((err) => { if (err.status !== 404) setError(err.message); });
  }, [userId]);

  async function save(e) {
    e.preventDefault();
    setError("");
    setStatus("");
    try {
      await api.savePreferences(userId, {
        budgetMax: Number(budgetMax),
        preferredBrands: brands.split(",").map((b) => b.trim()).filter(Boolean),
        priorities,
      });
      setStatus("Saved");
      onSaved?.();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <form className="card" onSubmit={save}>
      <h2>My preferences</h2>
      <label>
        Budget (₹, the most you want to pay)
        <input type="number" min="0" step="500" required value={budgetMax} onChange={(e) => setBudgetMax(e.target.value)} />
      </label>
      <label>
        Preferred brands (comma separated)
        <input placeholder="Samsung, OnePlus" value={brands} onChange={(e) => setBrands(e.target.value)} />
      </label>

      <fieldset>
        <legend>How much does each feature matter?</legend>
        {rules.priorityKeys.map((key) => (
          <div className="prio" key={key}>
            <span className="prio-name">{key}</span>
            <div className="prio-levels">
              {LEVELS.map((label, value) => (
                <button
                  type="button"
                  key={value}
                  className={(priorities[key] || 0) === value ? "chip on" : "chip"}
                  onClick={() => setPriorities({ ...priorities, [key]: value })}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        ))}
        <p className="muted small">"Most" counts three times as much as "A little" in the score.</p>
      </fieldset>

      {error && <p className="error">{error}</p>}
      {status && <p className="ok">{status}</p>}
      <button className="primary">Save preferences</button>
    </form>
  );
}
