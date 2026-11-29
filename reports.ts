import { onCall } from "firebase-functions/v2/https";
import { getStorage } from "firebase-admin/storage";
import ExcelJS from "exceljs";
import PDFDocument from "pdfkit";
import { Document, Packer, Paragraph, Table, TableRow, TableCell, HeadingLevel, TextRun, WidthType } from "docx";
import { db, FieldValue, HttpsError, CALL_OPTS, requirePerm, audit, str } from "./common";

type Period = "daily" | "monthly" | "yearly";
type Row = (string | number)[];
interface ReportData { title: string; subtitle: string; kpis: [string, string | number][]; tables: { name: string; head: string[]; rows: Row[] }[]; }

/** Bornes [start, end[ en chaînes ISO UTC. (Fuseau hôtel : à raffiner lors du Lot 8 — voir README « Limites connues ».) */
function bounds(period: Period, value: string): [Date, Date] {
  const ok = { daily: /^\d{4}-\d{2}-\d{2}$/, monthly: /^\d{4}-\d{2}$/, yearly: /^\d{4}$/ }[period];
  if (!ok || !ok.test(value)) throw new HttpsError("invalid-argument", "Période invalide (AAAA-MM-JJ | AAAA-MM | AAAA).");
  const s = new Date(period === "daily" ? value : period === "monthly" ? `${value}-01` : `${value}-01-01`);
  const e = new Date(s);
  if (period === "daily") e.setUTCDate(e.getUTCDate() + 1); else if (period === "monthly") e.setUTCMonth(e.getUTCMonth() + 1); else e.setUTCFullYear(e.getUTCFullYear() + 1);
  return [s, e];
}

async function collect(hotelId: string, period: Period, value: string): Promise<ReportData> {
  const [s, e] = bounds(period, value);
  const hotel = (await db.doc(`hotels/${hotelId}`).get()).data() ?? {};
  const cur = hotel.currency ?? "GNF";
  const [pays, exps, rooms] = await Promise.all([
    db.collection("payments").where("hotelId", "==", hotelId).where("createdAt", ">=", s).where("createdAt", "<", e).get(),
    db.collection("expenses").where("hotelId", "==", hotelId).where("createdAt", ">=", s).where("createdAt", "<", e).get(),
    db.collection("rooms").where("hotelId", "==", hotelId).get(),
  ]);
  const sd = s.toISOString().slice(0, 10), ed = e.toISOString().slice(0, 10);
  // Séjours chevauchant la période (checkIn < fin ET checkOut > début) — filtre appliqué en mémoire
  const resv = (await db.collection("reservations").where("hotelId", "==", hotelId).where("checkIn", "<", ed).get()).docs
    .map((d) => d.data()).filter((r) => r.checkOut > sd && ["checked_in", "checked_out"].includes(r.status));

  const received = pays.docs.map((d) => d.data()).filter((p) => p.status === "posted" || p.status === "refund" || p.status === "refunded");
  const income = received.filter((p) => p.status !== "refunded").reduce((a, p) => a + p.amount, 0);
  const paidExp = exps.docs.map((d) => d.data()).filter((x) => x.status === "paid");
  const expTotal = paidExp.reduce((a, x) => a + x.amount, 0);
  const periodNights = Math.round((e.getTime() - s.getTime()) / 86400000);
  let soldNights = 0, roomRevenue = 0;
  for (const r of resv) {
    const from = r.checkIn > sd ? r.checkIn : sd, to = r.checkOut < ed ? r.checkOut : ed;
    const n = Math.max(0, Math.round((Date.parse(to) - Date.parse(from)) / 86400000));
    soldNights += n; roomRevenue += n * r.rateSnapshot.nightlyRate;
  }
  const sellable = rooms.docs.filter((d) => !["out_of_order", "blocked"].includes(d.data().operationalStatus)).length * periodNights;
  const occ = sellable ? ((soldNights / sellable) * 100).toFixed(1) + " %" : "n/a";
  const adr = soldNights ? Math.round(roomRevenue / soldNights) : 0;
  const revpar = sellable ? Math.round(roomRevenue / sellable) : 0;
  const byMethod: Record<string, number> = {};
  received.filter((p) => p.status !== "refunded").forEach((p) => (byMethod[p.method] = (byMethod[p.method] ?? 0) + p.amount));

  return {
    title: `Rapport ${ { daily: "journalier", monthly: "mensuel", yearly: "annuel" }[period] } — ${hotel.name ?? hotelId}`,
    subtitle: `Période : ${value} • Devise : ${cur} • Généré le ${new Date().toISOString()}`,
    kpis: [["Encaissements nets", `${income} ${cur}`], ["Dépenses payées", `${expTotal} ${cur}`], ["Résultat de trésorerie", `${income - expTotal} ${cur}`],
      ["Taux d'occupation", occ], ["ADR (revenu chambres / nuitées vendues)", `${adr} ${cur}`], ["RevPAR (revenu chambres / nuitées vendables)", `${revpar} ${cur}`]],
    tables: [
      { name: "Encaissements par mode", head: ["Mode", `Montant (${cur})`], rows: Object.entries(byMethod) },
      { name: "Dépenses payées", head: ["Date", "Catégorie", "Bénéficiaire", `Montant (${cur})`], rows: paidExp.map((x) => [x.paidAt?.toDate?.().toISOString().slice(0, 10) ?? "", x.categoryId, x.beneficiary, x.amount]) },
      { name: "Séjours sur la période", head: ["Code", "Arrivée", "Départ", "Statut", `Total (${cur})`], rows: resv.map((r) => [r.code, r.checkIn, r.checkOut, r.status, r.totals.total]) },
    ],
  };
}

async function toXlsx(r: ReportData) {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Synthèse");
  ws.addRow([r.title]).font = { bold: true, size: 14 }; ws.addRow([r.subtitle]); ws.addRow([]);
  r.kpis.forEach(([k, v]) => ws.addRow([k, v]));
  ws.columns = [{ width: 48 }, { width: 28 }];
  for (const t of r.tables) {
    const w = wb.addWorksheet(t.name.slice(0, 31));
    w.addRow(t.head).font = { bold: true };
    t.rows.forEach((row) => w.addRow(row));
    w.columns = t.head.map(() => ({ width: 22 }));
  }
  return Buffer.from(await wb.xlsx.writeBuffer());
}
function toPdf(r: ReportData): Promise<Buffer> {
  return new Promise((resolve) => {
    const doc = new PDFDocument({ size: "A4", margin: 40, bufferPages: true });
    const chunks: Buffer[] = [];
    doc.on("data", (c) => chunks.push(c)); doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.fontSize(16).text(r.title).fontSize(8).fillColor("#555").text(r.subtitle).moveDown().fillColor("#000").fontSize(10);
    r.kpis.forEach(([k, v]) => doc.text(`${k} : ${v}`));
    for (const t of r.tables) {
      doc.moveDown().fontSize(12).text(t.name).fontSize(9).text(t.head.join("  |  "));
      t.rows.slice(0, 500).forEach((row) => doc.text(row.join("  |  ")));
    }
    const n = doc.bufferedPageRange().count;
    for (let i = 0; i < n; i++) { doc.switchToPage(i); doc.fontSize(7).text(`Page ${i + 1}/${n}`, 40, 800, { align: "right" }); }
    doc.end();
  });
}
async function toDocx(r: ReportData) {
  const cell = (t: string | number) => new TableCell({ children: [new Paragraph(String(t))] });
  const kids: (Paragraph | Table)[] = [new Paragraph({ text: r.title, heading: HeadingLevel.HEADING_1 }), new Paragraph({ children: [new TextRun({ text: r.subtitle, size: 16 })] })];
  r.kpis.forEach(([k, v]) => kids.push(new Paragraph(`${k} : ${v}`)));
  for (const t of r.tables) {
    kids.push(new Paragraph({ text: t.name, heading: HeadingLevel.HEADING_2 }));
    kids.push(new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows: [new TableRow({ children: t.head.map(cell) }), ...t.rows.map((row) => new TableRow({ children: row.map(cell) }))] }));
  }
  return Buffer.from(await Packer.toBuffer(new Document({ sections: [{ children: kids }] })));
}

/** Génère, archive (Storage privé) et renvoie une URL signée de 15 min. */
export const generateReport = onCall({ ...CALL_OPTS, memory: "512MiB", timeoutSeconds: 120 }, async (req) => {
  const d = req.data ?? {};
  const { uid, perms } = await requirePerm(req, d.hotelId, "reports.generate");
  const format = str(d.format, "format", 5) as "pdf" | "docx" | "xlsx";
  if (!["pdf", "docx", "xlsx"].includes(format)) throw new HttpsError("invalid-argument", "Format : pdf | docx | xlsx.");
  if (!(perms.includes("*") || perms.includes("reports.export"))) throw new HttpsError("permission-denied", "Export non autorisé.");
  const period = str(d.period, "period", 10) as Period;
  const data = await collect(d.hotelId, period, str(d.value, "value", 10));
  const buf = format === "pdf" ? await toPdf(data) : format === "docx" ? await toDocx(data) : await toXlsx(data);
  const repRef = db.collection("reports").doc();
  const path = `reports/${d.hotelId}/${repRef.id}.${format}`;
  const file = getStorage().bucket().file(path);
  await file.save(buf, { resumable: false });
  await repRef.set({ hotelId: d.hotelId, reportType: "activity", period, value: d.value, format, generatedBy: uid, storagePath: path, status: "complete", calcVersion: "1.0", createdAt: FieldValue.serverTimestamp() });
  audit(null, { hotelId: d.hotelId, actorUid: uid, action: "report.generate", entity: "reports", entityId: repRef.id, after: { period, value: d.value, format } });
  return { id: repRef.id, ...(await signed(path)) };
});

async function signed(path: string) {
  const [url] = await getStorage().bucket().file(path).getSignedUrl({ action: "read", expires: Date.now() + 15 * 60 * 1000 });
  return { url, expiresInSeconds: 900 };
}
/** Re-téléchargement : droits revérifiés au moment du téléchargement. */
export const getReportDownloadUrl = onCall(CALL_OPTS, async (req) => {
  const d = req.data ?? {};
  const { uid } = await requirePerm(req, d.hotelId, "reports.export");
  const rep = (await db.doc(`reports/${str(d.reportId, "reportId")}`).get()).data();
  if (!rep || rep.hotelId !== d.hotelId) throw new HttpsError("not-found", "Rapport introuvable.");
  audit(null, { hotelId: d.hotelId, actorUid: uid, action: "report.download", entity: "reports", entityId: d.reportId });
  return signed(rep.storagePath);
});
