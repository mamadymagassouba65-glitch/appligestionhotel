import { initializeApp, getApps } from "firebase-admin/app";
import { getFirestore, FieldValue, Firestore, Transaction } from "firebase-admin/firestore";
import { CallableRequest, HttpsError } from "firebase-functions/v2/https";

if (!getApps().length) initializeApp();
export const db: Firestore = getFirestore();
export { FieldValue, HttpsError };
export const REGION = "europe-west1";
// enforceAppCheck : activer en staging/prod une fois App Check configuré (voir README)
export const CALL_OPTS = { region: REGION, enforceAppCheck: process.env.ENFORCE_APP_CHECK === "true" };

export const PERMISSIONS = [
  "dashboard.view",
  "reservations.view", "reservations.create", "reservations.update", "reservations.cancel", "reservations.assign_room",
  "frontdesk.checkin", "frontdesk.checkout",
  "rooms.view", "rooms.manage_status", "guests.view", "guests.manage",
  "finance.invoice.view", "finance.invoice.create", "finance.payment.create", "finance.refund.approve",
  "expenses.view", "expenses.create", "expenses.submit", "expenses.approve", "expenses.pay",
  "inventory.view", "inventory.manage", "maintenance.view", "maintenance.manage", "hr.view",
  "reports.view", "reports.generate", "reports.export",
  "branding.assets.manage", "branding.assets.use",
  "users.manage", "roles.manage", "settings.manage", "auditlogs.view", "hotels.manage",
] as const;
export type Permission = (typeof PERMISSIONS)[number];

/** Modèles de rôles (copiés dans memberships.permissions[hotelId] lors de l'affectation). */
export const ROLE_PRESETS: Record<string, string[]> = {
  owner: ["*"],
  general_manager: PERMISSIONS.filter((p) => !["users.manage", "roles.manage"].includes(p)),
  hotel_manager: PERMISSIONS.filter((p) => !["hotels.manage", "roles.manage"].includes(p)),
  receptionist: ["dashboard.view", "reservations.view", "reservations.create", "reservations.update", "reservations.assign_room",
    "frontdesk.checkin", "frontdesk.checkout", "rooms.view", "rooms.manage_status", "guests.view", "guests.manage", "finance.invoice.view", "finance.payment.create"],
  cashier: ["dashboard.view", "finance.invoice.view", "finance.payment.create", "expenses.view", "expenses.create"],
  accountant: ["dashboard.view", "finance.invoice.view", "finance.invoice.create", "expenses.view", "expenses.approve", "expenses.pay",
    "reports.view", "reports.generate", "reports.export"],
  storekeeper: ["inventory.view", "inventory.manage"],
  technician: ["maintenance.view", "maintenance.manage", "rooms.view"],
  auditor: ["dashboard.view", "reservations.view", "finance.invoice.view", "expenses.view", "reports.view", "auditlogs.view"],
};

export async function requirePerm(req: CallableRequest<any>, hotelId: unknown, perm: Permission) {
  if (!req.auth) throw new HttpsError("unauthenticated", "Connexion requise.");
  if (typeof hotelId !== "string" || !hotelId) throw new HttpsError("invalid-argument", "hotelId requis.");
  const snap = await db.doc(`memberships/${req.auth.uid}`).get();
  const m = snap.data();
  const perms: string[] | undefined = m?.permissions?.[hotelId];
  if (!m || m.status !== "active" || !perms || !(perms.includes("*") || perms.includes(perm)))
    throw new HttpsError("permission-denied", "Accès refusé.");
  return { uid: req.auth.uid, perms };
}

export function audit(tx: Transaction | null, e: { hotelId: string; actorUid: string; action: string; entity: string; entityId: string; before?: unknown; after?: unknown }) {
  const ref = db.collection("auditLogs").doc();
  const data = { before: null, after: null, ...e, createdAt: FieldValue.serverTimestamp() };
  if (tx) tx.set(ref, data); else void ref.set(data);
}

export function int(v: unknown, name: string, min = 0): number {
  if (typeof v !== "number" || !Number.isInteger(v) || v < min) throw new HttpsError("invalid-argument", `${name} doit être un entier ≥ ${min} (unité monétaire entière).`);
  return v;
}
export function str(v: unknown, name: string, max = 200): string {
  if (typeof v !== "string" || !v.trim() || v.length > max) throw new HttpsError("invalid-argument", `${name} invalide.`);
  return v.trim();
}
export function dateStr(v: unknown, name: string): string {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v) || isNaN(Date.parse(v))) throw new HttpsError("invalid-argument", `${name} doit être AAAA-MM-JJ.`);
  return v;
}
export const nightsBetween = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
