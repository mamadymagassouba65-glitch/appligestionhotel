import { FormEvent, useRef, useState } from "react";
import { call, newKey } from "../lib/firebase";
import { useAuth } from "../auth/AuthContext";
import { useHotelCollection } from "../lib/useCollection";

export default function Reservations() {
  const { hotelId, can } = useAuth();
  const res = useHotelCollection<any>("reservations", hotelId, "checkIn");
  const rooms = useHotelCollection<any>("rooms", hotelId);
  const guests = useHotelCollection<any>("guests", hotelId);
  const [f, setF] = useState({ guestId: "", roomId: "", checkIn: "", checkOut: "", adults: 1 });
  const [msg, setMsg] = useState(""); const [busy, setBusy] = useState(false);
  const key = useRef(newKey()); // même clé en cas de nouvel essai ; renouvelée après succès
  async function create(e: FormEvent) {
    e.preventDefault(); if (busy) return; setBusy(true); setMsg("");
    try { const r = await call("createReservation", { hotelId, ...f, idempotencyKey: key.current }); setMsg(`Réservation ${r.code ?? r.id} enregistrée.`); key.current = newKey(); }
    catch (x: any) { setMsg(x.message); } finally { setBusy(false); }
  }
  async function cancel(id: string) {
    const reason = prompt("Motif d'annulation ?"); if (!reason) return;
    try { await call("cancelReservation", { hotelId, reservationId: id, reason }); } catch (x: any) { setMsg(x.message); }
  }
  return (<><h1>Réservations</h1>{msg && <p className="warn">{msg}</p>}
    {can("reservations.create") && <form className="card inline" onSubmit={create}>
      <label>Client<select value={f.guestId} onChange={(e) => setF({ ...f, guestId: e.target.value })} required><option value="">—</option>{guests.rows.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}</select></label>
      <label>Chambre<select value={f.roomId} onChange={(e) => setF({ ...f, roomId: e.target.value })} required><option value="">—</option>{rooms.rows.map((r) => <option key={r.id} value={r.id}>{r.roomNumber}</option>)}</select></label>
      <label>Arrivée<input type="date" value={f.checkIn} onChange={(e) => setF({ ...f, checkIn: e.target.value })} required /></label>
      <label>Départ<input type="date" value={f.checkOut} min={f.checkIn} onChange={(e) => setF({ ...f, checkOut: e.target.value })} required /></label>
      <label>Adultes<input type="number" min={1} value={f.adults} onChange={(e) => setF({ ...f, adults: +e.target.value })} /></label>
      <button className="btn" disabled={busy}>Réserver</button></form>}
    <table><thead><tr><th>Code</th><th>Chambre</th><th>Arrivée</th><th>Départ</th><th>Statut</th><th>Total</th><th /></tr></thead><tbody>
      {res.rows.map((r) => <tr key={r.id}><td>{r.code}</td><td>{rooms.rows.find((x) => x.id === r.roomId)?.roomNumber}</td><td>{r.checkIn}</td><td>{r.checkOut}</td><td><span className="badge">{r.status}</span></td><td>{r.totals?.total} {r.currency}</td>
        <td>{can("reservations.cancel") && ["pending", "confirmed"].includes(r.status) && <button className="btn sm" onClick={() => cancel(r.id)}>Annuler</button>}</td></tr>)}</tbody></table>
    {res.error && <p className="err">{res.error}</p>}</>);
}
