// History.jsx: past checks, newest first, from GET /api/users/:id/history.
import { useEffect, useState } from "react";
import { api } from "../api.js";

export default function History({ userId, apiClient = api }) {
  const [items, setItems] = useState(null);
  const [error, setError] = useState("");

  const load = () => apiClient.history(userId).then(setItems).catch((e) => setError(e.message));
  useEffect(() => { load(); }, [userId]); // eslint-disable-line react-hooks/exhaustive-deps

  async function clear() {
    await apiClient.clearHistory(userId);
    load();
  }

  if (error) return <p className="error">{error}</p>;
  if (!items) return <p className="muted">Loading…</p>;

  return (
    <div className="card">
      <div className="row between">
        <h2>History</h2>
        {items.length > 0 && <button className="link" onClick={clear}>Clear history</button>}
      </div>
      {items.length === 0 ? (
        <p className="muted">No checks yet. Try "Should I buy this?".</p>
      ) : (
        <ul className="history">
          {items.map((it) => (
            <li key={it._id}>
              <span className={`pill ${it.score >= 75 ? "good" : it.score >= 50 ? "mid" : "low"}`}>{it.score}</span>
              <div>
                <strong>{it.product.title}</strong>
                <div className="muted small">
                  ₹{Number(it.product.price).toLocaleString("en-IN")} · {new Date(it.createdAt).toLocaleString("en-IN")}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
