import { createContext, useContext, useEffect, useState, ReactNode } from "react";
import { onAuthStateChanged, User, signOut } from "firebase/auth";
import { doc, onSnapshot } from "firebase/firestore";
import { auth, db } from "../lib/firebase";

interface Membership { status: string; hotelIds: string[]; permissions: Record<string, string[]>; roles: Record<string, string[]>; }
interface Ctx {
  user: User | null; membership: Membership | null; loading: boolean;
  hotelId: string | null; setHotelId: (id: string) => void; moduleFlags: Record<string, boolean>;
  can: (perm: string) => boolean; logout: () => Promise<void>;
}
const C = createContext<Ctx>(null as unknown as Ctx);
export const useAuth = () => useContext(C);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [membership, setMembership] = useState<Membership | null>(null);
  const [loading, setLoading] = useState(true);
  const [hotelId, setHotel] = useState<string | null>(localStorage.getItem("hms.hotelId"));
  const [flags, setFlags] = useState<Record<string, boolean>>({});

  useEffect(() => onAuthStateChanged(auth, (u) => { setUser(u); if (!u) { setMembership(null); setLoading(false); } }), []);
  useEffect(() => {
    if (!user) return;
    return onSnapshot(doc(db, "memberships", user.uid), (s) => {
      const m = s.exists() ? (s.data() as Membership) : null;
      setMembership(m); setLoading(false);
      if (m && (!hotelId || !m.hotelIds.includes(hotelId))) setHotel(m.hotelIds[0] ?? null);
    }, () => setLoading(false));
  }, [user]);
  useEffect(() => {
    if (!hotelId) return;
    return onSnapshot(doc(db, "hotels", hotelId), (s) => setFlags(s.data()?.moduleFlags ?? {}), () => setFlags({}));
  }, [hotelId]);

  const value: Ctx = {
    user, membership, loading, hotelId, moduleFlags: flags,
    setHotelId: (id) => { localStorage.setItem("hms.hotelId", id); setHotel(id); },
    // Affichage uniquement : les règles Firestore et les Cloud Functions font foi.
    can: (p) => { const l = hotelId ? membership?.permissions?.[hotelId] ?? [] : []; return membership?.status === "active" && (l.includes("*") || l.includes(p)); },
    logout: () => signOut(auth),
  };
  return <C.Provider value={value}>{children}</C.Provider>;
}
