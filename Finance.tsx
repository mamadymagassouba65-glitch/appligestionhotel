import { useRef, useState } from "react";
import { call, newKey } from "../lib/firebase";
import { useAuth } from "../auth/AuthContext";
import { useHotelCollection } from "../lib/useCollection";

export default function Finance() {
  const { hotelId, can } = useAuth();
  const folios = useHotelCollection<any>("folios", hotelId);
  const invoices = useHotelCollection<any>("invoices", hotelId, "issuedAt");
  const payments = useHotelCollection<any>("payments", hotelId, "createdAt", 50);
  const [amt, setAmt] = useState<Record<string, number>>({}); const [method, setMethod] = useState("cash"); const [msg, setMsg] = useState("");
  const keys = useRef<Record<string, string>>({});
  async function pay(folioId: string) {
    keys.current[folioId] ??= newKey(); // nouvel essai réseau = même clé ⇒ aucun doublon
    try { await call("postPayment", { hotelId, folioId, amount: amt[folioId], method, idempotencyKey: keys.current[folioId] }); delete keys.current[folioId]; setAmt({ ...amt, [folioId]: 0 }); setMsg("Paiement enregistré."); }
    catch (x: any) { setMsg(x.message); }
  }
  async function refund(paymentId: string) {
    const reason = prompt("Motif du remboursement ?"); if (!reason) return;
    try { await call("refundPayment", { hotelId, paymentId, reason }); setMsg("Remboursement enregistré (contre-écriture)."); } catch (x: any) { setMsg(x.message); }
  }
  return (<><h1>Finance</h1>{msg && <p className="warn">{msg}</p>}
    <h3>Folios ouverts</h3><table><thead><tr><th>Réservation</th><th>Facturé</th><th>Payé</th><th>Solde</th><th>Encaisser</th></tr></thead><tbody>
      {folios.rows.filter((f) => f.status === "open").map((f) => <tr key={f.id}><td>{f.reservationId}</td><td>{f.charged}</td><td>{f.paid}</td><td>{f.balance} {f.currency}</td>
        <td>{can("finance.payment.create") && <><input type="number" min={1} max={f.balance} style={{ width: 100 }} value={amt[f.id] ?? ""} onChange={(e) => setAmt({ ...amt, [f.id]: +e.target.value })} />
          <select value={method} onChange={(e) => setMethod(e.target.value)}><option value="cash">Espèces</option><option value="card">Carte</option><option value="transfer">Virement</option><option value="mobile_money">Mobile Money</option></select>
          <button className="btn sm" onClick={() => pay(f.id)}>OK</button></>}</td></tr>)}</tbody></table>
    <h3>Factures</h3><table><thead><tr><th>N°</th><th>Total</th><th>Solde</th><th>Statut</th></tr></thead><tbody>
      {invoices.rows.map((i) => <tr key={i.id}><td>{i.number}</td><td>{i.totals?.total} {i.currency}</td><td>{i.balance}</td><td>{i.status}</td></tr>)}</tbody></table>
    <h3>Derniers paiements</h3><table><thead><tr><th>Montant</th><th>Mode</th><th>Statut</th><th /></tr></thead><tbody>
      {payments.rows.map((p) => <tr key={p.id}><td>{p.amount} {p.currency}</td><td>{p.method}</td><td>{p.status}</td><td>{can("finance.refund.approve") && p.status === "posted" && <button className="btn sm" onClick={() => refund(p.id)}>Rembourser</button>}</td></tr>)}</tbody></table></>);
}
