import { FormEvent, useState } from "react";
import { addDoc, collection, serverTimestamp } from "firebase/firestore";
import { db } from "../lib/firebase";
import { useAuth } from "../auth/AuthContext";
import { useHotelCollection } from "../lib/useCollection";

export default function Guests() {
  const { hotelId, can } = useAuth();
  const { rows, error } = useHotelCollection<any>("guests", hotelId);
  const [name, setName] = useState(""); const [phone, setPhone] = useState(""); const [email, setEmail] = useState(""); const [err, setErr] = useState("");
  async function add(e: FormEvent) { e.preventDefault(); setErr("");
    try { await addDoc(collection(db, "guests"), { hotelId, type: "person", name, contacts: { phone, email }, preferences: {}, consent: { marketing: false }, createdAt: serverTimestamp() }); setName(""); setPhone(""); setEmail(""); }
    catch (x: any) { setErr(x.message); } }
  return (<><h1>Clients</h1>{(err || error) && <p className="err">{err || error}</p>}
    {can("guests.manage") && <form className="card inline" onSubmit={add}>
      <label>Nom<input value={name} onChange={(e) => setName(e.target.value)} required /></label>
      <label>Téléphone<input value={phone} onChange={(e) => setPhone(e.target.value)} /></label>
      <label>Email<input type="email" value={email} onChange={(e) => setEmail(e.target.value)} /></label><button className="btn">Ajouter</button>
      <small className="warn">Ne collecter que les données nécessaires (consentement marketing désactivé par défaut).</small></form>}
    <table><thead><tr><th>Nom</th><th>Téléphone</th><th>Email</th></tr></thead><tbody>
      {rows.map((g) => <tr key={g.id}><td>{g.name}</td><td>{g.contacts?.phone}</td><td>{g.contacts?.email}</td></tr>)}</tbody></table></>);
}
