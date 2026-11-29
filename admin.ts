import { onCall } from "firebase-functions/v2/https";
import { getAuth } from "firebase-admin/auth";
import { db, FieldValue, HttpsError, CALL_OPTS, requirePerm, audit, str, ROLE_PRESETS, PERMISSIONS } from "./common";

/**
 * Première utilisation : crée tenant + hôtel + membership « owner » pour l'appelant.
 * Refusé si l'appelant possède déjà un tenant. Catalogue de permissions publié pour l'UI.
 */
export const bootstrapTenant = onCall(CALL_OPTS, async (req) => {
  if (!req.auth) throw new HttpsError("unauthenticated", "Connexion requise.");
  const uid = req.auth.uid;
  const d = req.data ?? {};
  const mRef = db.doc(`memberships/${uid}`);
  return db.runTransaction(async (tx) => {
    if ((await tx.get(mRef)).exists) throw new HttpsError("already-exists", "Compte déjà initialisé.");
    const tenantRef = db.collection("tenants").doc();
    const hotelRef = db.collection("hotels").doc();
    tx.set(tenantRef, { ownerUid: uid, planId: "starter", status: "active", createdAt: FieldValue.serverTimestamp() });
    tx.set(hotelRef, {
      tenantId: tenantRef.id, name: str(d.hotelName, "hotelName", 120), address: typeof d.address === "string" ? d.address.slice(0, 200) : "",
      timezone: typeof d.timezone === "string" ? d.timezone : "Africa/Conakry", currency: typeof d.currency === "string" ? d.currency.slice(0, 3) : "GNF",
      settings: { taxRateBp: 0, checkInTime: "14:00", checkOutTime: "12:00", nightAuditTime: "03:00" },
      moduleFlags: { reservations: true, frontdesk: true, rooms: true, guests: true, finance: true, expenses: true, reports: true, restaurant: false, inventory: false, maintenance: false, hr: false, events: false, compliance: false, branding: false },
      createdAt: FieldValue.serverTimestamp(),
    });
    tx.set(mRef, { uid, tenantId: tenantRef.id, hotelIds: [hotelRef.id], roles: { [hotelRef.id]: ["owner"] }, permissions: { [hotelRef.id]: ["*"] }, status: "active" });
    tx.set(db.doc(`users/${uid}`), { uid, displayName: req.auth!.token.name ?? req.auth!.token.email ?? "", email: req.auth!.token.email ?? "", status: "active", tenantIds: [tenantRef.id] }, { merge: true });
    audit(tx, { hotelId: hotelRef.id, actorUid: uid, action: "tenant.bootstrap", entity: "tenants", entityId: tenantRef.id });
    return { tenantId: tenantRef.id, hotelId: hotelRef.id };
  });
});

/** Crée l'utilisateur (si besoin) et lui affecte un rôle dans un hôtel. Permissions copiées depuis ROLE_PRESETS. */
export const changeUserRole = onCall(CALL_OPTS, async (req) => {
  const d = req.data ?? {};
  const { uid: actor } = await requirePerm(req, d.hotelId, "users.manage");
  const hotelId = d.hotelId as string;
  const role = str(d.role, "role", 40);
  if (!ROLE_PRESETS[role]) throw new HttpsError("invalid-argument", "Rôle inconnu.");
  if (role === "owner") throw new HttpsError("permission-denied", "Le rôle propriétaire ne s'attribue pas.");
  const email = str(d.email, "email", 200).toLowerCase();
  let user;
  try { user = await getAuth().getUserByEmail(email); }
  catch { user = await getAuth().createUser({ email, password: str(d.temporaryPassword, "temporaryPassword", 100), emailVerified: false }); }
  const hotel = (await db.doc(`hotels/${hotelId}`).get()).data();
  if (!hotel) throw new HttpsError("not-found", "Hôtel introuvable.");
  const mRef = db.doc(`memberships/${user.uid}`);
  await db.runTransaction(async (tx) => {
    const m = (await tx.get(mRef)).data();
    if (m && m.tenantId !== hotel.tenantId) throw new HttpsError("failed-precondition", "Utilisateur rattaché à une autre organisation.");
    const status = d.disable === true ? "disabled" : "active";
    tx.set(mRef, {
      uid: user.uid, tenantId: hotel.tenantId, status,
      hotelIds: Array.from(new Set([...(m?.hotelIds ?? []), hotelId])),
      roles: { ...(m?.roles ?? {}), [hotelId]: [role] },
      permissions: { ...(m?.permissions ?? {}), [hotelId]: ROLE_PRESETS[role] },
    }, { merge: true });
    tx.set(db.doc(`users/${user.uid}`), { uid: user.uid, email, displayName: user.displayName ?? email, status, tenantIds: [hotel.tenantId] }, { merge: true });
    audit(tx, { hotelId, actorUid: actor, action: "user.role_change", entity: "memberships", entityId: user.uid, before: m?.roles?.[hotelId] ?? null, after: { role, status } });
  });
  return { uid: user.uid };
});

export const listPermissions = onCall(CALL_OPTS, async (req) => {
  if (!req.auth) throw new HttpsError("unauthenticated", "Connexion requise.");
  return { permissions: PERMISSIONS, roles: Object.keys(ROLE_PRESETS) };
});
