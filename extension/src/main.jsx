import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import Login from "../../frontend/src/components/Login.jsx";
import PreferencesForm from "../../frontend/src/components/PreferencesForm.jsx";
import ScoreCard from "../../frontend/src/components/ScoreCard.jsx";
import History from "../../frontend/src/components/History.jsx";
import Orders from "./Orders.jsx";
import "./styles.css";

function send(type, fields = {}) {
  return new Promise((resolve, reject) => {
    chrome.runtime.sendMessage({ type, ...fields }, (response) => {
      if (chrome.runtime.lastError) return reject(new Error(chrome.runtime.lastError.message));
      if (response?.error) return reject(new Error(response.error));
      resolve(response);
    });
  });
}

const extensionApi = {
  login: async (email) => (await send("LOGIN", { email })).user,
  getPreferences: async () => (await send("GET_PREFERENCES")).preferences,
  savePreferences: async (_userId, preferences) => (await send("SAVE_PREFERENCES", { preferences })).preferences,
  history: () => send("GET_HISTORY"),
  clearHistory: () => send("CLEAR_HISTORY"),
  orders: async () => (await send("GET_ORDERS")).orders,
};

function App() {
  const [user, setUser] = useState(null);
  const [preferences, setPreferences] = useState(null);
  const [suggestion, setSuggestion] = useState(null);
  const [progress, setProgress] = useState(null);
  const [rules, setRules] = useState(null);
  const [tab, setTab] = useState("product");
  const [productState, setProductState] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [consent, setConsent] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editorInitial, setEditorInitial] = useState(null);
  const [savedMessage, setSavedMessage] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    Promise.all([send("GET_CONTEXT"), send("GET_RULES")])
      .then(([context, loadedRules]) => {
        setUser(context.user);
        setPreferences(context.preferences);
        setSuggestion(context.suggestion);
        if (context.suggestion) setTab("preferences");
        setProgress(context.progress);
        setRules(loadedRules);
      })
      .catch((e) => setError(e.message));
    send("GET_ACTIVE_PRODUCT").then(setProductState).catch((e) => setError(e.message));
    const listener = (changes, area) => {
      if (area !== "local") return;
      if (changes.orderLearningProgress) setProgress(changes.orderLearningProgress.newValue || null);
      if (changes.orderSuggestion) {
        const nextSuggestion = changes.orderSuggestion.newValue || null;
        setSuggestion(nextSuggestion);
        if (nextSuggestion) setTab("preferences");
      }
      if (changes.lastProductScore) setProductState(changes.lastProductScore.newValue || null);
    };
    chrome.storage.onChanged.addListener(listener);
    return () => chrome.storage.onChanged.removeListener(listener);
  }, []);

  function beginEdit(source) {
    setEditorInitial(source || preferences || { budgetMax: 25000, budgets: { phone: 25000 } });
    setEditing(true);
    setSavedMessage("");
  }

  async function savePreferences(value = draft) {
    setBusy(true);
    setError("");
    try {
      const payload = {
        ...value,
        budgetMax: Number(value.budgetMax) || 0,
        budgets: Object.fromEntries(Object.entries(value.budgets || {})
          .filter(([, amount]) => amount !== "" && amount !== null && amount !== undefined)
          .map(([category, amount]) => [category, Number(amount)])),
      };
      const response = await send("SAVE_PREFERENCES", { preferences: payload });
      setPreferences(response.preferences);
      setSuggestion(null);
      setEditing(false);
      setSavedMessage("Preferences saved.");
      send("GET_ACTIVE_PRODUCT").then(setProductState).catch((e) => setError(e.message));
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  }

  async function learn() {
    setBusy(true);
    setError("");
    try {
      await send("START_ORDER_LEARNING");
      setConsent(false);
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  }

  const currentScore = productState?.result;
  const noPreferences = !preferences && !editing;

  return <main>
    <header><div className="brand">Pickora <b>AI</b></div><span className="email">{user?.email || ""}</span></header>
    {!user ? <Login apiClient={extensionApi} onSignIn={(signedInUser) => {
      setUser(signedInUser);
      send("GET_PREFERENCES").then((response) => setPreferences(response.preferences)).catch((e) => setError(e.message));
      send("GET_ACTIVE_PRODUCT").then(setProductState).catch((e) => setError(e.message));
    }} /> : <>
      <nav>{[["product", "Product"], ["preferences", "Preferences"], ["orders", "Orders"], ["history", "Scores"]].map(([id, label]) =>
        <button key={id} className={tab === id ? "active" : ""} onClick={() => setTab(id)}>{label}</button>)}</nav>
      {error && <p className="error">{error}</p>}
      {tab === "orders" && <div className="content"><Orders apiClient={extensionApi} /></div>}
      {tab === "product" && <div className="content">
        {currentScore ? <ScoreCard result={currentScore} title={productState.product?.title} heading="Why it fits you" /> :
          <section className="card empty"><h2>This product</h2><p>          {noPreferences ? "Set preferences or learn from your orders to start scoring." : "Open a Flipkart product to see its score."}</p></section>}
        {noPreferences && <button className="primary full" onClick={() => { beginEdit(); setTab("preferences"); }}>Set starter preferences</button>}
      </div>}
      {tab === "preferences" && <div className="content">
        {progress?.status === "reading" || progress?.status === "opening" ?
          <div className="progress">Reading orders… {progress.count || 0} found</div> : null}
        {progress?.status === "complete" && <div className="success">Order reading complete ({progress.count || 0} orders).</div>}
        {progress?.status === "error" && <div className="error">{progress.error || "Could not read the orders page."}</div>}
        {!editing && suggestion && <section className="card">
          <h2>Based on your orders</h2><p className="muted">Review these suggestions. Nothing is saved until you confirm.</p>
          <Suggestion suggestion={suggestion} />
          {Object.keys(suggestion.budgets || {}).length > 0 ? <div className="actions">
            <button className="primary" disabled={busy} onClick={() => savePreferences(suggestion)}>Looks right, save</button>
            <button onClick={() => beginEdit(suggestion)}>Edit</button>
          </div> : <button onClick={() => beginEdit()}>Set preferences manually</button>}
        </section>}
        {!editing && !suggestion && <section className="card">
          <h2>{preferences ? "My preferences" : "Start with preferences"}</h2>
          <p className="muted">{preferences ? "Your saved preferences are used to score Flipkart products." : "Set a starter budget, or learn from your orders."}</p>
          <button className="primary full" onClick={() => beginEdit()}>Edit preferences</button>
        </section>}
        {editing && rules && <PreferencesForm
          userId={user._id}
          rules={rules}
          apiClient={extensionApi}
          categoryAware
          initialPreferences={editorInitial}
          onCancel={() => setEditing(false)}
          onSaved={(saved) => {
            setPreferences(saved);
            setEditing(false);
            setSavedMessage("Preferences saved.");
            send("GET_ACTIVE_PRODUCT").then(setProductState).catch((e) => setError(e.message));
          }}
        />}
        <section className="card learn">
          <h3>Learn from my Flipkart orders</h3>
          <p className="muted">Read your order history only after you approve. Personal, delivery and payment details are not collected.</p>
          {!consent ? <button onClick={() => setConsent(true)}>Review and continue</button> : <div className="consent">
            <strong>Before you continue</strong>
            <p>Pickora will read product titles, brands, prices paid, order dates, product links and public product specifications from the signed-in Flipkart page.</p>
            <p>These details are sent to your Pickora backend to suggest category budgets, brands and priorities. Addresses, order numbers, payment details, passwords and OTPs are not read or stored.</p>
            <p>Reading starts only when you choose Allow. It stops after 40 orders, 15 product pages or 3 minutes.</p>
            <div className="actions"><button onClick={() => setConsent(false)}>Skip</button><button className="primary" disabled={busy} onClick={learn}>Allow and open orders</button></div>
          </div>}
        </section>
        <section className="card privacy">
          <h3>Order data</h3><p className="muted">Delete imported order product details at any time. This does not delete your score history.</p>
          {!confirmDelete ? <button className="danger" onClick={() => setConfirmDelete(true)}>Delete my order data</button> :
            <div><p>Delete all imported order product details?</p><div className="actions">
              <button onClick={() => setConfirmDelete(false)}>Cancel</button>
              <button className="danger" onClick={async () => {
                try {
                  await send("DELETE_ORDER_DATA");
                  setSuggestion(null);
                  setProgress(null);
                  setConfirmDelete(false);
                  setSavedMessage("Imported order data deleted.");
                } catch (e) { setError(e.message); }
              }}>Delete data</button>
            </div></div>}
          {savedMessage && <p className="success">{savedMessage}</p>}
        </section>
        <button className="link" onClick={async () => { await send("LOGOUT"); setUser(null); setPreferences(null); }}>Sign out</button>
      </div>}
      {tab === "history" && <History userId={user._id} apiClient={extensionApi} />}
    </>}
    {error && user && <footer><button className="link" onClick={() => setError("")}>Dismiss</button></footer>}
  </main>;
}

function Suggestion({ suggestion }) {
  const categories = Object.keys(suggestion.budgets || {});
  return <div className="suggestion">
    {categories.length === 0 && <p className="muted">No supported order data was found yet.</p>}
    {categories.map((category) => <div key={category}><strong>{category}</strong>
      <div>Budget: ₹{Number(suggestion.budgets[category]).toLocaleString("en-IN")}</div>
      <div>Brands: {(suggestion.brandsByCategory?.[category] || []).join(", ") || "None detected"}</div>
      <div>Priorities inferred from repeated specs: {Object.entries(suggestion.prioritiesByCategory?.[category] || {}).map(([key, value]) => `${key} ${value}/3`).join(" · ") || "No repeated specification evidence yet"}</div>
    </div>)}
    <OrderEvidence profiles={suggestion.orderInsightsByCategory} />
  </div>;
}

function OrderEvidence({ profiles }) {
  const categories = Object.entries(profiles || {});
  if (!categories.length) return null;
  return <details className="order-evidence">
    <summary>Show order evidence used for these suggestions</summary>
    {categories.map(([category, profile]) => (
      <div className="evidence-category" key={category}>
        <strong>{category}: {profile.orderCount} orders</strong>
        {profile.spending && <div>
          Average paid ₹{Number(profile.spending.average).toLocaleString("en-IN")} · range ₹{Number(profile.spending.min).toLocaleString("en-IN")}–₹{Number(profile.spending.max).toLocaleString("en-IN")}
        </div>}
        <div>Detected brands: {profile.brands?.map(({ brand, count }) => `${brand} (${count})`).join(", ") || "None"}</div>
        {Object.keys(profile.specifications || {}).length > 0 && <div>
          Specs: {Object.entries(profile.specifications).map(([key, data]) => {
            const value = data.values
              ? data.values.map((entry) => `${entry.value} (${entry.count})`).join(", ")
              : `avg ${data.average}, range ${data.min}–${data.max}`;
            return `${key.replace(/_/g, " ")} ${value}`;
          }).join(" · ")}
        </div>}
      </div>
    ))}
  </details>;
}

createRoot(document.getElementById("root")).render(<App />);
