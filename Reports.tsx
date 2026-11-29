import { useState } from "react";
import { call } from "../lib/firebase";
import { useAuth } from "../auth/AuthContext";
import { useHotelCollection } from "../lib/useCollection";

export default function Reports() {
  const { hotelId, can } = useAuth();
  const hist = useHotelCollection<any>("reports", hotelId, "createdAt", 30);
  const [period, setPeriod] = useState("daily"); const [value, setValue] = useState(new Date().toISOString().slice(0, 10)); const [format, setFormat] = useState("pdf");
  const [msg, setMsg] = useState(""); const [busy, setBusy] = useState(false);
  const onPeriod = (p: string) => { setPeriod(p); const d = new Date().toISOString(); setValue(p === "daily" ? d.slice(0, 10) : p === "monthly" ? d.slice(0, 7) : d.slice(0, 4)); };
  async function gen() { setBusy(true); setMsg("");
    try { const r = await call("generateReport", { hotelId, period, value, format }); window.open(r.url, "_blank", "noopener"); setMsg("Rapport généré (lien valable 15 min)."); }
    catch (x: any) { setMsg(x.message); } finally { setBusy(false); } }
  async function again(id: string) { try { const r = await call("getReportDownloadUrl", { hotelId, reportId: id }); window.open(r.url, "_blank", "noopener"); } catch (x: any) { setMsg(x.message); } }
  return (<><h1>Rapports</h1>{msg && <p className="warn">{msg}</p>}
    {can("reports.generate") && <div className="card inline">
      <label>Périodicité<select value={period} onChange={(e) => onPeriod(e.target.value)}><option value="daily">Journalier</option><option value="monthly">Mensuel</option><option value="yearly">Annuel</option></select></label>
      <label>Période<input value={value} onChange={(e) => setValue(e.target.value)} placeholder="AAAA-MM-JJ | AAAA-MM | AAAA" /></label>
      <label>Format<select value={format} onChange={(e) => setFormat(e.target.value)}><option value="pdf">PDF</option><option value="docx">Word (.docx)</option><option value="xlsx">Excel (.xlsx)</option></select></label>
      <button className="btn" disabled={busy} onClick={gen}>{busy ? "Génération…" : "Générer"}</button></div>}
    <h3>Historique</h3><table><thead><tr><th>Période</th><th>Format</th><th>Statut</th><th /></tr></thead><tbody>
      {hist.rows.map((r) => <tr key={r.id}><td>{r.period} {r.value}</td><td>{r.format}</td><td>{r.status}</td><td>{can("reports.export") && <button className="btn sm" onClick={() => again(r.id)}>Télécharger</button>}</td></tr>)}</tbody></table></>);
}
