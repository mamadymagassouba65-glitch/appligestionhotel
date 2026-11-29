import { Navigate, Route, Routes } from "react-router-dom";
import { useAuth } from "./auth/AuthContext";
import Layout from "./components/Layout";
import Login from "./pages/Login";
import Onboarding from "./pages/Onboarding";
import Dashboard from "./pages/Dashboard";
import Reservations from "./pages/Reservations";
import FrontDesk from "./pages/FrontDesk";
import Rooms from "./pages/Rooms";
import Guests from "./pages/Guests";
import Finance from "./pages/Finance";
import Expenses from "./pages/Expenses";
import Reports from "./pages/Reports";
import Settings from "./pages/Settings";
import ComingSoon from "./pages/ComingSoon";
import { MODULES } from "./lib/modules";

export default function App() {
  const { user, membership, loading } = useAuth();
  if (loading) return <p style={{ padding: 20 }}>Chargement…</p>;
  if (!user) return <Routes><Route path="*" element={<Login />} /></Routes>;
  if (!membership) return <Onboarding />;
  if (membership.status !== "active") return <p style={{ padding: 20 }}>Compte désactivé. Contactez votre administrateur.</p>;
  const pages: Record<string, JSX.Element> = { dashboard: <Dashboard />, reservations: <Reservations />, frontdesk: <FrontDesk />, rooms: <Rooms />, guests: <Guests />, finance: <Finance />, expenses: <Expenses />, reports: <Reports />, settings: <Settings /> };
  return (
    <Routes>
      <Route path="/app" element={<Layout />}>
        <Route index element={<Navigate to="dashboard" replace />} />
        {MODULES.map((m) => <Route key={m.key} path={m.path.replace("/app/", "") + "/*"} element={pages[m.key] ?? <ComingSoon label={m.label} />} />)}
      </Route>
      <Route path="*" element={<Navigate to="/app/dashboard" replace />} />
    </Routes>
  );
}
