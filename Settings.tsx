import { FormEvent, useEffect, useState } from "react";
import { call } from "../lib/firebase";
import { useAuth } from "../auth/AuthContext";
import { useHotelCollection } from "../lib/useCollection";

export default function Settings() {
  const { hotelId, can } = useAuth();
  const logs = useHotelCollection<any>("auditLogs", can("auditlogs.view") ? hotelId : null, "createdAt", 30);
  const [roles, setRoles] = useState<string[]>([]); const [email, setEmail] = useState(""); const [role, setRole] = useState("receptionist"); const [pw, setPw] = useState(""); const [msg, setMsg] = useState("");
  useEffect(() => { call("listPermissions", {}).then((r) => setRoles(r.roles.filter((x: string) => x !== "owner"))).catch(() => {}); }, []);
  async function add(e: FormEvent) { e.preventDefault(); setMsg("");
    try { await call("changeUserRole", { hotelId, email, role, temporaryPassword: pw }); setMsg("Utilisateur affecté."); setEmail(""); setPw(""); } catch (x: any) { setMsg(x.message); } }
  return (<><h1>Administration</h1>{msg && <p className="warn">{msg}</p>}
    <form className="card inline" onSubmit={add}><b>Affecter un utilisateur</b>
      <label>Email<input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></label>
      <label>Rôle<select value={role} onChange={(e) => setRole(e.target.value)}>{roles.map((r) => <option key={r}>{r}</option>)}</select></label>
      <label>Mot de passe provisoire (si nouveau compte)<input type="password" minLength={8} value={pw} onChange={(e) => setPw(e.target.value)} /></label>
      <button className="btn">Valider</button></form>
    {can("auditlogs.view") && <><h3>Journal d'audit</h3><table><thead><tr><th>Action</th><th>Entité</th><th>Acteur</th></tr></thead><tbody>
      {logs.rows.map((l) => <tr key={l.id}><td>{l.action}</td><td>{l.entity}/{l.entityId}</td><td>{l.actorUid}</td></tr>)}</tbody></table></>}</>);
}
