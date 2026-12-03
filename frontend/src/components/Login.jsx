// Login.jsx: no passwords in this version. An email identifies the user (POST /api/users creates or finds them).
import { useState } from "react";
import { api } from "../api.js";

export default function Login({ onSignIn, apiClient = api }) {
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      onSignIn(await apiClient.login(email, name));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="card" onSubmit={submit}>
      <h2>Get started</h2>
      <p className="muted">Enter your email to save your preferences and history.</p>
      <label>Email<input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></label>
      <label>Name (optional)<input value={name} onChange={(e) => setName(e.target.value)} /></label>
      {error && <p className="error">{error}</p>}
      <button className="primary" disabled={busy}>{busy ? "Please wait…" : "Continue"}</button>
    </form>
  );
}
