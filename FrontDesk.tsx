import { useState } from "react";
import { call } from "../lib/firebase";
import { useAuth } from "../auth/AuthContext";
import { useHotelCollection } from "../lib/useCollection";

export default function FrontDesk() {
  const { hotelId, can } = useAuth();
  const res = useHotelCollection<any>("reservations", hotelId, "checkIn");
  const rooms = useHotelCollection<any>("rooms", hotelId);
  const [msg, setMsg] = useState(""); const [busy, setBusy] = useState<string | null>(null);
  const today = new Date().toISOString().slice(0, 10);
  async function act(fn: string, id: string, extra: object = {}) {
    if (busy) return; setBusy(id); setMsg("");
    try { await call(fn, { hotelId, reservationId: id, ...extra }); setMsg("Opération confirmée par le serveur."); } catch (x: any) { setMsg(x.message); } finally { setBusy(null); }
  }
  const num = (id: string) => rooms.rows.find((r) => r.id === id)?.roomNumber;
  const arrivals = res.rows.filter((r) => r.status === "confirmed" && r.checkIn <= today);
  const inHouse = res.rows.filter((r) => r.status === "checked_in");
  return (<><h1>Réception</h1>{msg && <p className="warn">{msg}</p>}
    <h3>Arrivées</h3><table><thead><tr><th>Code</th><th>Ch.</th><th>Arrivée</th><th /></tr></thead><tbody>
      {arrivals.map((r) => <tr key={r.id}><td>{r.code}</td><td>{num(r.roomId)}</td><td>{r.checkIn}</td><td>{can("frontdesk.checkin") && <button className="btn sm" disabled={!!busy} onClick={() => act("checkInGuest", r.id)}>Check-in</button>}</td></tr>)}</tbody></table>
    <h3>Clients présents</h3><table><thead><tr><th>Code</th><th>Ch.</th><th>Départ</th><th /></tr></thead><tbody>
      {inHouse.map((r) => <tr key={r.id}><td>{r.code}</td><td>{num(r.roomId)}</td><td>{r.checkOut}</td><td>{can("frontdesk.checkout") && <button className="btn sm" disabled={!!busy} onClick={() => act("checkOutGuest", r.id)}>Check-out</button>}</td></tr>)}</tbody></table>
    <p className="warn">Le check-out est refusé tant que le solde du folio n'est pas réglé (Finance → paiement).</p></>);
}
