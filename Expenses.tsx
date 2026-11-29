import { FormEvent, useRef, useState } from "react";
import { call, newKey } from "../lib/firebase";
import { useAuth } from "../auth/AuthContext";
import { useHotelCollection } from "../lib/useCollection";

export default function Expenses() {
  const { hotelId, can } = useAuth();
  const { rows, error } = useHotelCollection<any>("expenses", hotelId, "createdAt");
  const [f, setF] = useState({ category: "", amount: 0, beneficiary: "", reason: "" }); const [msg, setMsg] = useState("");
  const key = useRef(newKey());
  async function create(e: FormEvent) { e.preventDefault();
    try { await call("createExpense", { hotelId, ...f, idempotencyKey: key.current }); key.current = newKey(); setF({ category: "", amount: 0, beneficiary: "", reason: "" }); } catch (x: any) { setMsg(x.message); } }
  const act = (fn: string, id: string, extra: object = {}) => call(fn, { hotelId, expenseId: id, ...extra }).catch((x) => setMsg(x.message));
  return (<><h1>Dépenses</h1>{(msg || error) && <p className="err">{msg || error}</p>}
    {can("expenses.create") && <form className="card inline" onSubmit={create}>
      <label>Catégorie<input value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })} required /></label>
      <label>Montant<input type="number" min={1} step={1} value={f.amount} onChange={(e) => setF({ ...f, amount: +e.target.value })} required /></label>
      <label>Bénéficiaire<input value={f.beneficiary} onChange={(e) => setF({ ...f, beneficiary: e.target.value })} required /></label>
      <label>Motif<input value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} required /></label><button className="btn">Créer (brouillon)</button></form>}
    <table><thead><tr><th>Catégorie</th><th>Bénéficiaire</th><th>Montant</th><th>Statut</th><th>Actions</th></tr></thead><tbody>
      {rows.map((x) => <tr key={x.id}><td>{x.categoryId}</td><td>{x.beneficiary}</td><td>{x.amount} {x.currency}</td><td><span className="badge">{x.status}</span></td><td>
        {x.status === "draft" && can("expenses.submit") && <button className="btn sm" onClick={() => act("submitExpense", x.id)}>Soumettre</button>}
        {x.status === "submitted" && can("expenses.approve") && <><button className="btn sm" onClick={() => act("approveExpense", x.id)}>Approuver</button> <button className="btn sm" onClick={() => { const reason = prompt("Motif ?"); if (reason) act("rejectExpense", x.id, { reason }); }}>Rejeter</button></>}
        {x.status === "approved" && can("expenses.pay") && <button className="btn sm" onClick={() => act("payExpense", x.id)}>Payer</button>}</td></tr>)}</tbody></table></>);
}
