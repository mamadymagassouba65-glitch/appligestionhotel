import { FormEvent, useState } from "react";
import { addDoc, collection, doc, updateDoc } from "firebase/firestore";
import { db } from "../lib/firebase";
import { useAuth } from "../auth/AuthContext";
import { useHotelCollection } from "../lib/useCollection";

const STATES = ["available", "occupied", "dirty", "clean", "inspected", "blocked", "maintenance", "out_of_order"];
export default function Rooms() {
  const { hotelId, can } = useAuth();
  const rooms = useHotelCollection<any>("rooms", hotelId);
  const cats = useHotelCollection<any>("roomCategories", hotelId);
  const [num, setNum] = useState(""); const [cat, setCat] = useState(""); const [cap, setCap] = useState(2); const [err, setErr] = useState("");
  const [cName, setCName] = useState(""); const [cRate, setCRate] = useState(0);
  const manage = can("rooms.manage_status");
  async function addRoom(e: FormEvent) { e.preventDefault(); setErr("");
    try { await addDoc(collection(db, "rooms"), { hotelId, roomNumber: num, categoryId: cat || null, capacity: cap, amenities: [], operationalStatus: "clean", housekeepingState: "clean" }); setNum(""); } catch (x: any) { setErr(x.message); } }
  async function addCat(e: FormEvent) { e.preventDefault(); setErr("");
    try { await addDoc(collection(db, "roomCategories"), { hotelId, name: cName, capacity: cap, baseRate: cRate }); setCName(""); } catch (x: any) { setErr(x.message); } }
  const setState = (id: string, s: string) => updateDoc(doc(db, "rooms", id), { operationalStatus: s, housekeepingState: s }).catch((x) => setErr(x.message));
  return (<><h1>Hébergement</h1>
    {err && <p className="err">{err}</p>}
    {can("settings.manage") && <form className="card inline" onSubmit={addCat}><b>Catégorie</b>
      <label>Nom<input value={cName} onChange={(e) => setCName(e.target.value)} required /></label>
      <label>Tarif / nuit (entier)<input type="number" min={1} step={1} value={cRate} onChange={(e) => setCRate(+e.target.value)} required /></label><button className="btn">Ajouter</button></form>}
    {manage && <form className="card inline" onSubmit={addRoom}><b>Chambre</b>
      <label>N°<input value={num} onChange={(e) => setNum(e.target.value)} required /></label>
      <label>Catégorie<select value={cat} onChange={(e) => setCat(e.target.value)}><option value="">—</option>{cats.rows.map((c) => <option key={c.id} value={c.id}>{c.name} ({c.baseRate})</option>)}</select></label>
      <label>Capacité<input type="number" min={1} value={cap} onChange={(e) => setCap(+e.target.value)} /></label><button className="btn">Ajouter</button></form>}
    <table><thead><tr><th>N°</th><th>Catégorie</th><th>Cap.</th><th>État</th></tr></thead><tbody>
      {rooms.rows.map((r) => <tr key={r.id}><td>{r.roomNumber}</td><td>{cats.rows.find((c) => c.id === r.categoryId)?.name ?? "—"}</td><td>{r.capacity}</td>
        <td>{manage ? <select value={r.operationalStatus} onChange={(e) => setState(r.id, e.target.value)}>{STATES.map((s) => <option key={s}>{s}</option>)}</select> : r.operationalStatus}</td></tr>)}
    </tbody></table></>);
}
