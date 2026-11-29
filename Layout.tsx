import { useState } from "react";
import { NavLink, Outlet } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { MODULES } from "../lib/modules";

export default function Layout() {
  const { membership, hotelId, setHotelId, can, moduleFlags, logout, user } = useAuth();
  const [open, setOpen] = useState(window.innerWidth > 760);
  const online = navigator.onLine;
  const visible = MODULES.filter((m) => can(m.perm) && (m.flag === "always" || moduleFlags[m.flag]));
  return (<>
    <header className="top">
      <button onClick={() => setOpen(!open)} aria-label="Menu">☰</button>
      <b>HMS</b>
      {membership && membership.hotelIds.length > 1 && (
        <select value={hotelId ?? ""} onChange={(e) => setHotelId(e.target.value)}>
          {membership.hotelIds.map((h) => <option key={h} value={h}>{h}</option>)}
        </select>)}
      <span className="spacer" />
      {!online && <span className="badge">Hors ligne</span>}
      <span style={{ fontSize: 13 }}>{user?.email}</span>
      <button onClick={logout}>Déconnexion</button>
    </header>
    <div className="shell">
      <nav className={"side" + (open ? "" : " collapsed")}>
        {visible.map((m) => <NavLink key={m.key} to={m.path} className={({ isActive }) => (isActive ? "active" : "") + (m.ready ? "" : " soon")}>{m.label}{m.ready ? "" : " (bientôt)"}</NavLink>)}
      </nav>
      <main><Outlet /></main>
    </div>
  </>);
}
