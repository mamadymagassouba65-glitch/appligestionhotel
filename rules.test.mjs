// Lancer depuis /tests : npm install && npm test  (nécessite Firebase CLI + Java pour l'émulateur)
import { initializeTestEnvironment, assertFails, assertSucceeds } from "@firebase/rules-unit-testing";
import { readFileSync } from "node:fs";
import { before, after, test } from "node:test";
import { doc, getDoc, setDoc, updateDoc } from "firebase/firestore";

let env;
before(async () => {
  env = await initializeTestEnvironment({ projectId: "hms-rules-test", firestore: { rules: readFileSync("../firestore.rules", "utf8"), host: "127.0.0.1", port: 8080 } });
  await env.withSecurityRulesDisabled(async (ctx) => {
    const d = ctx.firestore();
    await setDoc(doc(d, "memberships/alice"), { status: "active", hotelIds: ["A"], permissions: { A: ["reservations.view", "rooms.view", "rooms.manage_status"] } });
    await setDoc(doc(d, "memberships/bob"), { status: "active", hotelIds: ["B"], permissions: { B: ["reservations.view"] } });
    await setDoc(doc(d, "reservations/r1"), { hotelId: "A", code: "R1" });
    await setDoc(doc(d, "rooms/room1"), { hotelId: "A", roomNumber: "101" });
  });
});
after(() => env.cleanup());

test("hôtel B ne lit pas les données de l'hôtel A", async () => { await assertFails(getDoc(doc(env.authenticatedContext("bob").firestore(), "reservations/r1"))); });
test("hôtel A lit ses réservations", async () => { await assertSucceeds(getDoc(doc(env.authenticatedContext("alice").firestore(), "reservations/r1"))); });
test("aucune écriture directe sur reservations", async () => { await assertFails(updateDoc(doc(env.authenticatedContext("alice").firestore(), "reservations/r1"), { status: "cancelled" })); });
test("utilisateur ne peut pas s'auto-attribuer des permissions", async () => { await assertFails(setDoc(doc(env.authenticatedContext("bob").firestore(), "memberships/bob"), { status: "active", permissions: { B: ["*"] } })); });
test("changement de hotelId interdit sur une chambre", async () => { await assertFails(updateDoc(doc(env.authenticatedContext("alice").firestore(), "rooms/room1"), { hotelId: "B" })); });
test("anonyme refusé", async () => { await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(), "reservations/r1"))); });
