// PreferencesForm.jsx: feature 1. Budget, preferred brands and how much each feature matters (0-3).
import { useEffect, useState } from "react";
import { api } from "../api.js";

const LEVELS = ["Ignore", "A little", "A lot", "Most"];

export default function PreferencesForm({
  userId,
  rules,
  onSaved,
  onCancel,
  apiClient = api,
  categoryAware = false,
  initialPreferences,
}) {
  const [budgetMax, setBudgetMax] = useState("");
  const [brands, setBrands] = useState("");
  const [priorities, setPriorities] = useState({});
  const [budgets, setBudgets] = useState({});
  const [brandsByCategory, setBrandsByCategory] = useState({});
  const [prioritiesByCategory, setPrioritiesByCategory] = useState({});
  const [orderInsightsByCategory, setOrderInsightsByCategory] = useState({});
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const categoryNames = [...new Set([
    ...(rules.categories || []),
    ...Object.keys(budgets || {}),
    ...Object.keys(brandsByCategory || {}),
    ...Object.keys(prioritiesByCategory || {}),
    ...Object.keys(orderInsightsByCategory || {}),
  ])];

  // Load saved preferences, if any.
  useEffect(() => {
    (initialPreferences ? Promise.resolve(initialPreferences) : apiClient.getPreferences(userId))
      .then((p) => {
        setBudgetMax(p.budgetMax);
        setBrands((p.preferredBrands || []).join(", "));
        setPriorities(p.priorities || {});
        setBudgets(p.budgets || {});
        setBrandsByCategory(p.brandsByCategory || {});
        setPrioritiesByCategory(p.prioritiesByCategory || {});
        setOrderInsightsByCategory(p.orderInsightsByCategory || {});
      })
      .catch((err) => { if (err.status !== 404) setError(err.message); });
  }, [userId, apiClient, initialPreferences]);

  async function save(e) {
    e.preventDefault();
    setError("");
    setStatus("");
    try {
      const payload = {
        budgetMax: Number(budgetMax),
        preferredBrands: brands.split(",").map((b) => b.trim()).filter(Boolean),
        priorities,
      };
      if (categoryAware) Object.assign(payload, {
        budgets: Object.fromEntries(Object.entries(budgets)
          .filter(([, amount]) => amount !== "" && amount !== null && amount !== undefined)
          .map(([category, amount]) => [category, Number(amount)])),
        brandsByCategory,
        prioritiesByCategory,
        orderInsightsByCategory,
      });
      const saved = await apiClient.savePreferences(userId, payload);
      setStatus("Saved");
      onSaved?.(saved);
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

      {categoryAware && (
        <fieldset>
          <legend>Category-specific preferences</legend>
          {categoryNames.map((category) => (
            <section className="category-preferences" key={category}>
              <h3>{category[0].toUpperCase() + category.slice(1)}</h3>
              <label>
                Budget (₹)
                <input
                  type="number"
                  min="0"
                  step="5000"
                  value={budgets[category] ?? ""}
                  onChange={(e) => setBudgets({ ...budgets, [category]: e.target.value })}
                />
              </label>
              <label>
                Preferred brands
                <input
                  placeholder="Samsung, OnePlus"
                  value={(brandsByCategory[category] || []).join(", ")}
                  onChange={(e) => setBrandsByCategory({
                    ...brandsByCategory,
                    [category]: e.target.value.split(",").map((brand) => brand.trim()).filter(Boolean),
                  })}
                />
              </label>
              {Object.keys(rules.rules[category] || {}).map((key) => (
                <div className="prio" key={key}>
                  <span className="prio-name">{key}</span>
                  <select
                    value={prioritiesByCategory[category]?.[key] ?? priorities[key] ?? 0}
                    onChange={(e) => setPrioritiesByCategory({
                      ...prioritiesByCategory,
                      [category]: { ...prioritiesByCategory[category], [key]: Number(e.target.value) },
                    })}
                  >
                    {LEVELS.map((label, value) => <option key={value} value={value}>{value} · {label}</option>)}
                  </select>
                </div>
              ))}
            </section>
          ))}
        </fieldset>
      )}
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
      {onCancel && <button type="button" onClick={onCancel}>Cancel</button>}
    </form>
  );
}
