import { onCall } from "firebase-functions/v2/https";
import { db, FieldValue, HttpsError, CALL_OPTS, requirePerm, audit, int, str, dateStr, nightsBetween } from "./common";

const ACTIVE = ["pending", "confirmed", "checked_in"];

/** Crée une réservation : disponibilité, capacité et tarif vérifiés côté serveur (transaction). */
export const createReservation = onCall(CALL_OPTS, async (req) => {
  const d = req.data ?? {};
  const { uid } = await requirePerm(req, d.hotelId, "reservations.create");
  const hotelId = d.hotelId as string;
  const roomId = str(d.roomId, "roomId");
  const guestId = str(d.guestId, "guestId");
  const checkIn = dateStr(d.checkIn, "checkIn");
  const checkOut = dateStr(d.checkOut, "checkOut");
  const adults = int(d.adults ?? 1, "adults", 1);
  const nights = nightsBetween(checkIn, checkOut);
  if (nights < 1 || nights > 365) throw new HttpsError("invalid-argument", "Dates invalides.");
  const source = typeof d.source === "string" ? d.source.slice(0, 40) : "direct";
  const idem = str(d.idempotencyKey, "idempotencyKey", 80);

  const resRef = db.doc(`reservations/${hotelId}_${idem}`);
  return db.runTransaction(async (tx) => {
    const existing = await tx.get(resRef);
    if (existing.exists) return { id: resRef.id, duplicate: true };

    const [room, guest] = await Promise.all([tx.get(db.doc(`rooms/${roomId}`)), tx.get(db.doc(`guests/${guestId}`))]);
    if (!room.exists || room.data()!.hotelId !== hotelId) throw new HttpsError("not-found", "Chambre introuvable.");
    if (!guest.exists || guest.data()!.hotelId !== hotelId) throw new HttpsError("not-found", "Client introuvable.");
    const r = room.data()!;
    if (["blocked", "out_of_order", "maintenance"].includes(r.operationalStatus)) throw new HttpsError("failed-precondition", "Chambre non vendable.");
    if (adults > (r.capacity ?? 1)) throw new HttpsError("failed-precondition", "Capacité dépassée.");

    const cat = r.categoryId ? await tx.get(db.doc(`roomCategories/${r.categoryId}`)) : null;
    const nightlyRate = int(r.rateOverride ?? cat?.data()?.baseRate ?? 0, "tarif");
    if (nightlyRate <= 0) throw new HttpsError("failed-precondition", "Aucun tarif défini pour cette chambre.");

    // Chevauchement : checkIn_existant < checkOut_nouveau ET checkOut_existant > checkIn_nouveau
    const q = await tx.get(db.collection("reservations").where("roomId", "==", roomId).where("status", "in", ACTIVE).where("checkOut", ">", checkIn));
    if (q.docs.some((x) => x.data().checkIn < checkOut)) throw new HttpsError("already-exists", "Chambre déjà réservée sur cette période.");

    const hotel = (await tx.get(db.doc(`hotels/${hotelId}`))).data();
    const taxRateBp = int(hotel?.settings?.taxRateBp ?? 0, "taxRateBp"); // points de base : 1800 = 18 %
    const subtotal = nightlyRate * nights;
    const tax = Math.round((subtotal * taxRateBp) / 10000);
    const code = `R${checkIn.replace(/-/g, "").slice(2)}-${resRef.id.slice(-5).toUpperCase()}`;
    const doc = {
      hotelId, code, guestIds: [guestId], roomId, categoryId: r.categoryId ?? null, checkIn, checkOut, nights, adults,
      status: "confirmed", source, currency: hotel?.currency ?? "GNF",
      rateSnapshot: { nightlyRate, taxRateBp, categoryId: r.categoryId ?? null },
      totals: { subtotal, tax, total: subtotal + tax }, createdBy: uid, createdAt: FieldValue.serverTimestamp(),
    };
    tx.set(resRef, doc);
    audit(tx, { hotelId, actorUid: uid, action: "reservation.create", entity: "reservations", entityId: resRef.id, after: { code, checkIn, checkOut, roomId } });
    return { id: resRef.id, code };
  });
});

export const cancelReservation = onCall(CALL_OPTS, async (req) => {
  const d = req.data ?? {};
  const { uid } = await requirePerm(req, d.hotelId, "reservations.cancel");
  const ref = db.doc(`reservations/${str(d.reservationId, "reservationId")}`);
  const reason = str(d.reason, "reason", 300);
  await db.runTransaction(async (tx) => {
    const s = await tx.get(ref);
    if (!s.exists || s.data()!.hotelId !== d.hotelId) throw new HttpsError("not-found", "Réservation introuvable.");
    if (!["pending", "confirmed"].includes(s.data()!.status)) throw new HttpsError("failed-precondition", "Annulation impossible dans cet état.");
    tx.update(ref, { status: "cancelled", cancelReason: reason, cancelledBy: uid, cancelledAt: FieldValue.serverTimestamp() });
    audit(tx, { hotelId: d.hotelId, actorUid: uid, action: "reservation.cancel", entity: "reservations", entityId: ref.id, before: { status: s.data()!.status }, after: { status: "cancelled", reason } });
  });
  return { ok: true };
});

/** Check-in : crée le folio (compte du séjour) et marque la chambre occupée. */
export const checkInGuest = onCall(CALL_OPTS, async (req) => {
  const d = req.data ?? {};
  const { uid } = await requirePerm(req, d.hotelId, "frontdesk.checkin");
  const ref = db.doc(`reservations/${str(d.reservationId, "reservationId")}`);
  return db.runTransaction(async (tx) => {
    const s = await tx.get(ref);
    const r = s.data();
    if (!r || r.hotelId !== d.hotelId) throw new HttpsError("not-found", "Réservation introuvable.");
    if (r.status !== "confirmed") throw new HttpsError("failed-precondition", "Seule une réservation confirmée peut être enregistrée.");
    const roomRef = db.doc(`rooms/${r.roomId}`);
    const room = (await tx.get(roomRef)).data();
    if (!room || ["dirty", "blocked", "out_of_order", "maintenance", "occupied"].includes(room.operationalStatus))
      throw new HttpsError("failed-precondition", `Chambre non prête (${room?.operationalStatus}).`);
    const folioRef = db.doc(`folios/${ref.id}`);
    tx.set(folioRef, { hotelId: d.hotelId, reservationId: ref.id, guestId: r.guestIds[0], status: "open", balance: r.totals.total, charged: r.totals.total, paid: 0, currency: r.currency, createdAt: FieldValue.serverTimestamp() });
    tx.update(ref, { status: "checked_in", checkedInAt: FieldValue.serverTimestamp(), checkedInBy: uid });
    tx.update(roomRef, { operationalStatus: "occupied", housekeepingState: "occupied" });
    audit(tx, { hotelId: d.hotelId, actorUid: uid, action: "frontdesk.checkin", entity: "reservations", entityId: ref.id });
    return { ok: true, folioId: folioRef.id };
  });
});

/** Check-out : émet la facture, refuse si solde > 0 sauf approbation de créance explicite. */
export const checkOutGuest = onCall(CALL_OPTS, async (req) => {
  const d = req.data ?? {};
  const { uid, perms } = await requirePerm(req, d.hotelId, "frontdesk.checkout");
  const ref = db.doc(`reservations/${str(d.reservationId, "reservationId")}`);
  const allowDebt = d.allowReceivable === true;
  if (allowDebt && !(perms.includes("*") || perms.includes("finance.invoice.create")))
    throw new HttpsError("permission-denied", "Créance non autorisée pour ce rôle.");
  return db.runTransaction(async (tx) => {
    const s = await tx.get(ref);
    const r = s.data();
    if (!r || r.hotelId !== d.hotelId) throw new HttpsError("not-found", "Réservation introuvable.");
    if (r.status !== "checked_in") throw new HttpsError("failed-precondition", "Séjour non en cours.");
    const folioRef = db.doc(`folios/${ref.id}`);
    const folio = (await tx.get(folioRef)).data()!;
    if (folio.balance > 0 && !allowDebt) throw new HttpsError("failed-precondition", `Solde restant : ${folio.balance} ${folio.currency}.`);
    const invRef = db.doc(`invoices/${ref.id}`);
    tx.set(invRef, {
      hotelId: d.hotelId, number: `F-${r.code}`, folioId: folioRef.id, reservationId: ref.id, guestId: r.guestIds[0],
      lines: [{ label: `Hébergement ${r.nights} nuit(s)`, qty: r.nights, unitPrice: r.rateSnapshot.nightlyRate, amount: r.totals.subtotal }],
      taxes: [{ label: "Taxes", amount: r.totals.tax }], totals: r.totals, currency: r.currency,
      paid: folio.paid, balance: folio.balance, status: folio.balance > 0 ? "receivable" : "paid", issuedAt: FieldValue.serverTimestamp(),
    });
    tx.update(folioRef, { status: "closed" });
    tx.update(ref, { status: "checked_out", checkedOutAt: FieldValue.serverTimestamp(), checkedOutBy: uid });
    tx.update(db.doc(`rooms/${r.roomId}`), { operationalStatus: "dirty", housekeepingState: "dirty" });
    audit(tx, { hotelId: d.hotelId, actorUid: uid, action: "frontdesk.checkout", entity: "reservations", entityId: ref.id, after: { invoice: invRef.id, balance: folio.balance } });
    return { ok: true, invoiceId: invRef.id };
  });
});
