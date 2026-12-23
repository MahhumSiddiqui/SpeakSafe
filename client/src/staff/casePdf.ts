import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from 'pdf-lib';

// Case summary PDF for the committee. Built entirely in the member's browser from the case they have
// already decrypted, so the server never sees the content. Every page carries who exported it and
// when (accountability), and the export itself is written to the tamper-evident audit log first.

export interface PdfInput {
  id: string; category: string; mode: string; status: string; aboutOther: boolean; submittedAt: string;
  fingerprint: string; sealOk: boolean | null; due: string | null;
  report: { description: string; when: string; where: string; subjectId?: string; identity: { mode: string; name?: string; contact?: string } };
  attachments: { kind: string; size: number; createdAt: string }[];
  messages: { who: string; at: string; text?: string; voice?: boolean }[];
  notes: { by: string; at: string; text: string }[];
  activity: { at: string; text: string }[];
  exportedBy: string;
}

const W = 595.28; // A4 in points
const H = 841.89;
const M = 50;
const NAVY = rgb(15 / 255, 42 / 255, 74 / 255);
const MUTED = rgb(0.33, 0.36, 0.41);
const LINE = rgb(0.86, 0.88, 0.91);

/** The built-in PDF fonts only cover Western European letters. Text in Urdu or another script is not
 * dropped silently: the PDF says it is there and should be read in SpeakSafe. */
export function pdfSafe(input: string): string {
  const s = input
    .replace(/[\u2018\u2019]/g, "'").replace(/[\u201C\u201D]/g, '"').replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2026/g, '...').replace(/\u00A0/g, ' ').replace(/\r/g, '');
  const letters = s.replace(/\s/g, '');
  const foreign = letters.replace(/[\x20-\x7E\xA1-\xFF]/g, '');
  if (letters && foreign.length / letters.length > 0.3) return '[This text is in Urdu or another script. Please read it in SpeakSafe.]';
  return s.replace(/[^\n\x20-\x7E\xA1-\xFF]/g, '?');
}

const fmt = (d: string) => new Date(d).toLocaleString('en-US', { month: 'long', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });

export async function buildCasePdf(c: PdfInput): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(`SpeakSafe case ${c.id} (confidential)`);
  doc.setProducer('SpeakSafe');
  doc.setCreator('SpeakSafe');
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const mono = await doc.embedFont(StandardFonts.Courier);

  let page: PDFPage = doc.addPage([W, H]);
  let y = H - M;

  const newPage = () => { page = doc.addPage([W, H]); y = H - M; };
  const need = (h: number) => { if (y - h < M + 30) newPage(); };

  const wrap = (text: string, f: PDFFont, size: number, width: number) => {
    const out: string[] = [];
    for (const para of pdfSafe(text).split('\n')) {
      let line = '';
      for (const word of para.split(/\s+/)) {
        const next = line ? `${line} ${word}` : word;
        if (f.widthOfTextAtSize(next, size) <= width) { line = next; continue; }
        if (line) out.push(line);
        // a single word longer than the line is cut into pieces
        let w = word;
        while (f.widthOfTextAtSize(w, size) > width) {
          let i = w.length;
          while (i > 1 && f.widthOfTextAtSize(w.slice(0, i), size) > width) i--;
          out.push(w.slice(0, i)); w = w.slice(i);
        }
        line = w;
      }
      out.push(line);
    }
    return out;
  };
  const text = (t: string, opts: { f?: PDFFont; size?: number; color?: ReturnType<typeof rgb>; x?: number; width?: number; gap?: number } = {}) => {
    const f = opts.f ?? font; const size = opts.size ?? 10.5; const x = opts.x ?? M; const width = opts.width ?? W - M - x;
    for (const l of wrap(t, f, size, width)) {
      need(size * 1.45);
      page.drawText(l, { x, y: y - size, size, font: f, color: opts.color ?? rgb(0.07, 0.09, 0.15) });
      y -= size * 1.45;
    }
    y -= opts.gap ?? 0;
  };
  const heading = (t: string) => {
    need(40); y -= 10;
    page.drawText(t, { x: M, y: y - 13, size: 13, font: bold, color: NAVY });
    y -= 20;
    page.drawLine({ start: { x: M, y }, end: { x: W - M, y }, thickness: 0.8, color: LINE });
    y -= 10;
  };
  const row = (label: string, value: string) => {
    need(16);
    page.drawText(pdfSafe(label), { x: M, y: y - 10.5, size: 9.5, font, color: MUTED });
    const before = y;
    text(value, { x: M + 150, size: 10.5 });
    if (y === before) y -= 15;
    y -= 2;
  };

  // Title block
  page.drawRectangle({ x: 0, y: H - 92, width: W, height: 92, color: NAVY });
  page.drawText('SpeakSafe', { x: M, y: H - 42, size: 18, font: bold, color: rgb(1, 1, 1) });
  page.drawText('Case summary - CONFIDENTIAL', { x: M, y: H - 64, size: 11, font, color: rgb(0.69, 0.75, 0.84) });
  page.drawText(c.id, { x: W - M - mono.widthOfTextAtSize(c.id, 16), y: H - 50, size: 16, font: mono, color: rgb(1, 1, 1) });
  y = H - 120;

  heading('Case details');
  row('Type of concern', c.category);
  row('How the reporter is known', c.mode);
  row('Report is about', c.aboutOther ? 'Someone else (witness report)' : 'The reporter');
  row('Status', c.status);
  row('Received', fmt(c.submittedAt));
  if (c.due) row('Next step due', c.due);
  row('Tamper-proof seal', c.sealOk ? 'Matches: the report has not been changed since it was sent' : c.sealOk === false ? 'DOES NOT MATCH: do not rely on this content' : 'Not checked');
  row('Seal (SHA-256)', c.fingerprint.toUpperCase().match(/.{1,8}/g)!.join(' '));

  heading('The report');
  text(c.report.description || '(No description)', { gap: 6 });
  row('When it happened', c.report.when);
  if (c.report.where) row('Where', c.report.where);
  if (c.report.subjectId) row('ID of the person named', c.report.subjectId);
  if (c.report.identity.name) row('Reporter name', c.report.identity.name);
  if (c.report.identity.contact) row('Reporter contact', c.report.identity.contact);

  heading(`Evidence (${c.attachments.length})`);
  if (!c.attachments.length) text('No files.', { color: MUTED });
  c.attachments.forEach((a, i) => text(`${i + 1}. ${a.kind === 'voice' ? 'Voice note' : a.kind === 'image' ? 'Photo' : 'PDF document'} - ${Math.max(1, Math.round(a.size / 1024))} KB - added ${fmt(a.createdAt)}`));
  if (c.attachments.length) text('Files are not copied into this PDF. Open them in SpeakSafe.', { color: MUTED, size: 9.5 });

  heading(`Messages with the reporter (${c.messages.length})`);
  if (!c.messages.length) text('No messages.', { color: MUTED });
  for (const m of c.messages) {
    text(`${m.who} - ${fmt(m.at)}`, { f: bold, size: 9.5 });
    text(m.text ? m.text : m.voice ? '[Voice note: listen in SpeakSafe]' : '[Could not be opened]', { gap: 6 });
  }

  heading(`Private committee notes (${c.notes.length})`);
  if (!c.notes.length) text('No notes.', { color: MUTED });
  for (const n of c.notes) {
    text(`${n.by} - ${fmt(n.at)}`, { f: bold, size: 9.5 });
    text(n.text, { gap: 6 });
  }

  heading('Activity');
  for (const a of c.activity) text(`${fmt(a.at)}   ${a.text}`, { size: 9.5 });

  // Footer on every page: who exported it, when, and page numbers.
  const stamp = `Exported by ${pdfSafe(c.exportedBy)} on ${fmt(new Date().toISOString())}. Confidential: do not share. This export is recorded in the audit log.`;
  const pages = doc.getPages();
  pages.forEach((p, i) => {
    p.drawLine({ start: { x: M, y: 40 }, end: { x: W - M, y: 40 }, thickness: 0.6, color: LINE });
    p.drawText(stamp, { x: M, y: 27, size: 7.5, font, color: MUTED, maxWidth: W - 2 * M - 60 });
    const pn = `Page ${i + 1} of ${pages.length}`;
    p.drawText(pn, { x: W - M - font.widthOfTextAtSize(pn, 7.5), y: 27, size: 7.5, font, color: MUTED });
  });
  return doc.save();
}
