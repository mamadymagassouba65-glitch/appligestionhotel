import { useEffect, useState } from "react";
import { collection, query, where, orderBy, limit, onSnapshot, QueryConstraint } from "firebase/firestore";
import { db } from "./firebase";

/** Liste paginée (limite) filtrée par hotelId — requis par les règles Firestore. */
export function useHotelCollection<T = any>(name: string, hotelId: string | null, order?: string, max = 100) {
  const [rows, setRows] = useState<(T & { id: string })[]>([]);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!hotelId) return;
    const c: QueryConstraint[] = [where("hotelId", "==", hotelId)];
    if (order) c.push(orderBy(order, "desc"));
    c.push(limit(max));
    return onSnapshot(query(collection(db, name), ...c), (s) => { setRows(s.docs.map((d) => ({ id: d.id, ...(d.data() as T) }))); setError(null); },
      (e) => setError(e.message));
  }, [name, hotelId, order, max]);
  return { rows, error };
}
