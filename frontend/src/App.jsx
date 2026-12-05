// App.jsx: sign in with an email, then three tabs: Preferences, Should I Buy This?, History.
import { useEffect, useState } from "react";
import { api } from "./api.js";
import Login from "./components/Login.jsx";
import PreferencesForm from "./components/PreferencesForm.jsx";
import AnalyzeForm from "./components/AnalyzeForm.jsx";
import History from "./components/History.jsx";

const TABS = [
  { id: "prefs", label: "My preferences" },
  { id: "analyze", label: "Should I buy this?" },
  { id: "history", label: "History" },
];

export default function App() {
  // The signed-in user is kept in localStorage so a refresh keeps you signed in.
  const [user, setUser] = useState(() => {
    try { return JSON.parse(localStorage.getItem("pickoraUser")); } catch { return null; }
  });
  const [rules, setRules] = useState(null);
  const [tab, setTab] = useState("prefs");
  const [error, setError] = useState("");

  useEffect(() => {
    api.rules().then(setRules).catch(() => setError("Cannot reach the API. Is the backend running on port 5001?"));
  }, []);

  function signIn(u) {
    localStorage.setItem("pickoraUser", JSON.stringify(u));
    setUser(u);
  }
  function signOut() {
    localStorage.removeItem("pickoraUser");
    setUser(null);
  }

  return (
    <div className="app">
      <header className="top">
        <h1>Pickora <span>AI</span></h1>
        {user && (
          <div className="who">
            {user.email} <button className="link" onClick={signOut}>Sign out</button>
          </div>
        )}
      </header>

      {error && <p className="error">{error}</p>}

      {!user ? (
        <Login onSignIn={signIn} />
      ) : (
        <>
          <nav className="tabs">
            {TABS.map((t) => (
              <button key={t.id} className={tab === t.id ? "tab on" : "tab"} onClick={() => setTab(t.id)}>
                {t.label}
              </button>
            ))}
          </nav>
          {rules && tab === "prefs" && <PreferencesForm userId={user._id} rules={rules} onSaved={() => setTab("analyze")} />}
          {rules && tab === "analyze" && <AnalyzeForm userId={user._id} rules={rules} onNeedPrefs={() => setTab("prefs")} />}
          {tab === "history" && <History userId={user._id} />}
        </>
      )}
    </div>
  );
}
