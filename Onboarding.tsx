import { FormEvent, useState } from "react";
import { call } from "../lib/firebase";

export default function Onboarding() {
  const [hotelName, setName] = useState(""); const [currency, setCur] = useState("GNF"); const [err, setErr] = useState(""); const [busy, setBusy] = useState(false);
  async function go(e: FormEvent) {
    e.preventDefault(); setBusy(true); setErr("");
    try { await call("bootstrapTenant", { hotelName, currency }); } catch (x: any) { setErr(x.message); setBusy(false); }
  }
  return (
    <form className="card login" onSubmit={go}>
      <h1>Créer votre premier hôtel</h1>
      <p className="warn">Ce compte devient propriétaire. Les autres utilisateurs sont ajoutés depuis Administration.</p>
      <label>Nom de l'hôtel<input value={hotelName} onChange={(e) => setName(e.target.value)} required /></label><br />
      <label>Devise (ISO)<input value={currency} maxLength={3} onChange={(e) => setCur(e.target.value.toUpperCase())} required /></label><br />
      {err && <p className="err">{err}</p>}
      <button className="btn" disabled={busy}>Créer</button>
    </form>
  );
}
