import { useAuth } from "../auth/AuthContext";
import { useHotelCollection } from "../lib/useCollection";

export default function Dashboard() {
  const { hotelId, can } = useAuth();
  const rooms = useHotelCollection("rooms", can("rooms.view") ? hotelId : null);
  const res = useHotelCollection<any>("reservations", can("reservations.view") ? hotelId : null, "checkIn", 300);
  const today = new Date().toISOString().slice(0, 10);
  const sellable = rooms.rows.filter((r: any) => !["blocked", "out_of_order"].includes(r.operationalStatus)).length;
  const occupied = rooms.rows.filter((r: any) => r.operationalStatus === "occupied").length;
  const arrivals = res.rows.filter((r) => r.checkIn === today && r.status === "confirmed").length;
  const departures = res.rows.filter((r) => r.checkOut === today && r.status === "checked_in").length;
  const k = (l: string, v: string | number) => <div className="card kpi" key={l}><span>{l}</span><b>{v}</b></div>;
  return (<><h1>Tableau de bord</h1>
    <div className="kpis">{[k("Chambres vendables", sellable), k("Occupées", occupied), k("Taux d'occupation (instantané)", sellable ? Math.round((occupied / sellable) * 100) + " %" : "n/a"), k("Arrivées du jour", arrivals), k("Départs du jour", departures)]}</div>
    <p className="warn">Indicateurs calculés à partir des données chargées (limite 300 réservations). Les ADR/RevPAR officiels sont dans les Rapports (calcul serveur).</p>
    {(rooms.error || res.error) && <p className="err">{rooms.error ?? res.error}</p>}
  </>);
}
