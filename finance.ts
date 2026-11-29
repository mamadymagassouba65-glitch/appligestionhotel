import { onCall } from "firebase-functions/v2/https";
import { db, FieldValue, HttpsError, CALL_OPTS, requirePerm, audit, int, str } from "./common";

const METHODS = ["cash", "card", "transfer", "mobile_money"];

/** Paiement idempotent : l'ID du document = hotelId_idempotencyKey ⇒ un rejeu ne crée pas de 2e paiement. */
export const postPayment = onCall(CALL_OPTS, async (req) => {
  const d = req.data ?? {};
  const { uid } = await requirePerm(req, d.hotelId, "finance.payment.create");
  const hotelId = d.hotelId as string;
  const amount = int(d.amount, "amount", 1);
  const method = str(d.method, "method", 20);
  if (!METHODS.includes(method)) throw new HttpsError("invalid-argument", "Mode de paiement inconnu.");
  const folioId = str(d.folioId, "folioId");
  const key = str(d.idempotencyKey, "idempotencyKey", 80);
  const payRef = db.doc(`payments/${hotelId}_${key}`);
  const folioRef = db.doc(`folios/${folioId}`);

  return db.runTransaction(async (tx) => {
    const [pay, folioSnap] = await Promise.all([tx.get(payRef), tx.get(folioRef)]);
    if (pay.exists) return { id: payRef.id, duplicate: true };
    const f = folioSnap.data();
    if (!f || f.hotelId !== hotelId) throw new HttpsError("not-found", "Folio introuvable.");
    if (f.status !== "open") throw new HttpsError("failed-precondition", "Folio clos.");
    if (amount > f.balance) throw new HttpsError("failed-precondition", `Montant supérieur au solde (${f.balance}).`);
    const sessionId = typeof d.cashSessionId === "string" ? d.cashSessionId : null;
    tx.set(payRef, { hotelId, folioId, amount, currency: f.currency, method, reference: typeof d.reference === "string" ? d.reference.slice(0, 80) : null,
      status: "posted", cashierUid: uid, cashSessionId: sessionId, createdAt: FieldValue.serverTimestamp() });
    tx.update(folioRef, { paid: f.paid + amount, balance: f.balance - amount });
    if (method === "cash")
      tx.set(db.doc(`cashMovements/pay_${payRef.id}`), { hotelId, sessionId, type: "in", amount, sourceType: "payment", sourceId: payRef.id, createdAt: FieldValue.serverTimestamp() });
    audit(tx, { hotelId, actorUid: uid, action: "payment.post", entity: "payments", entityId: payRef.id, after: { amount, method, folioId } });
    return { id: payRef.id };
  });
});

/** Remboursement = contre-écriture liée au paiement d'origine (jamais de suppression). */
export const refundPayment = onCall(CALL_OPTS, async (req) => {
  const d = req.data ?? {};
  const { uid } = await requirePerm(req, d.hotelId, "finance.refund.approve");
  const hotelId = d.hotelId as string;
  const orig = db.doc(`payments/${str(d.paymentId, "paymentId")}`);
  const reason = str(d.reason, "reason", 300);
  const refundRef = db.doc(`payments/refund_${orig.id}`);
  return db.runTransaction(async (tx) => {
    const [o, rf] = await Promise.all([tx.get(orig), tx.get(refundRef)]);
    if (rf.exists) return { id: refundRef.id, duplicate: true };
    const p = o.data();
    if (!p || p.hotelId !== hotelId || p.status !== "posted") throw new HttpsError("failed-precondition", "Paiement non remboursable.");
    const folioRef = db.doc(`folios/${p.folioId}`);
    const f = (await tx.get(folioRef)).data()!;
    tx.set(refundRef, { hotelId, folioId: p.folioId, amount: -p.amount, currency: p.currency, method: p.method, status: "refund", refundOf: orig.id, reason, cashierUid: uid, createdAt: FieldValue.serverTimestamp() });
    tx.update(orig, { status: "refunded" });
    if (f.status === "open") tx.update(folioRef, { paid: f.paid - p.amount, balance: f.balance + p.amount });
    if (p.method === "cash")
      tx.set(db.doc(`cashMovements/refund_${orig.id}`), { hotelId, sessionId: null, type: "out", amount: p.amount, sourceType: "refund", sourceId: refundRef.id, createdAt: FieldValue.serverTimestamp() });
    audit(tx, { hotelId, actorUid: uid, action: "payment.refund", entity: "payments", entityId: orig.id, after: { reason } });
    return { id: refundRef.id };
  });
});

/** Cycle dépense : draft → submitted → approved|rejected → paid. */
export const createExpense = onCall(CALL_OPTS, async (req) => {
  const d = req.data ?? {};
  const { uid } = await requirePerm(req, d.hotelId, "expenses.create");
  const ref = db.doc(`expenses/${d.hotelId}_${str(d.idempotencyKey, "idempotencyKey", 80)}`);
  const data = { hotelId: d.hotelId, categoryId: str(d.category, "category", 60), amount: int(d.amount, "amount", 1), beneficiary: str(d.beneficiary, "beneficiary", 120),
    reason: str(d.reason, "reason", 300), currency: typeof d.currency === "string" ? d.currency.slice(0, 3) : "GNF", status: "draft", requestedBy: uid, createdAt: FieldValue.serverTimestamp() };
  return db.runTransaction(async (tx) => {
    if ((await tx.get(ref)).exists) return { id: ref.id, duplicate: true };
    tx.set(ref, data);
    audit(tx, { hotelId: d.hotelId, actorUid: uid, action: "expense.create", entity: "expenses", entityId: ref.id });
    return { id: ref.id };
  });
});

type Step = { perm: "expenses.submit" | "expenses.approve" | "expenses.pay"; from: string[]; to: string };
async function moveExpense(req: any, step: Step, extra?: (e: any, uid: string) => Record<string, unknown>) {
  const d = req.data ?? {};
  const { uid } = await requirePerm(req, d.hotelId, step.perm);
  const ref = db.doc(`expenses/${str(d.expenseId, "expenseId")}`);
  return db.runTransaction(async (tx) => {
    const s = await tx.get(ref);
    const e = s.data();
    if (!e || e.hotelId !== d.hotelId) throw new HttpsError("not-found", "Dépense introuvable.");
    if (!step.from.includes(e.status)) throw new HttpsError("failed-precondition", `Transition impossible depuis « ${e.status} ».`);
    if (step.perm === "expenses.approve" && e.requestedBy === uid) throw new HttpsError("permission-denied", "Le demandeur ne peut pas approuver sa propre dépense.");
    const patch = { status: step.to, ...(extra?.(e, uid) ?? {}) };
    tx.update(ref, patch);
    if (step.to === "paid")
      tx.set(db.doc(`cashMovements/exp_${ref.id}`), { hotelId: d.hotelId, sessionId: d.cashSessionId ?? null, type: "out", amount: e.amount, sourceType: "expense", sourceId: ref.id, createdAt: FieldValue.serverTimestamp() });
    audit(tx, { hotelId: d.hotelId, actorUid: uid, action: `expense.${step.to}`, entity: "expenses", entityId: ref.id, before: { status: e.status }, after: { status: step.to } });
    return { ok: true };
  });
}
export const submitExpense = onCall(CALL_OPTS, (req) => moveExpense(req, { perm: "expenses.submit", from: ["draft"], to: "submitted" }));
export const approveExpense = onCall(CALL_OPTS, (req) => moveExpense(req, { perm: "expenses.approve", from: ["submitted"], to: "approved" }, (_e, uid) => ({ approvedBy: uid, approvedAt: FieldValue.serverTimestamp() })));
export const rejectExpense = onCall(CALL_OPTS, (req) => moveExpense(req, { perm: "expenses.approve", from: ["submitted"], to: "rejected" }, (_e, uid) => ({ rejectedBy: uid, rejectReason: str(req.data?.reason, "reason", 300) })));
// ID de mouvement déterministe (exp_<id>) + transition unique ⇒ pas de double écriture de trésorerie.
export const payExpense = onCall(CALL_OPTS, (req) => moveExpense(req, { perm: "expenses.pay", from: ["approved"], to: "paid" }, (_e, uid) => ({ paidBy: uid, paidAt: FieldValue.serverTimestamp() })));
