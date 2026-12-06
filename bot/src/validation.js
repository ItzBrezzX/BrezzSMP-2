export const REPORT_CATEGORIES = new Set([
  'killaura', 'fly', 'xray', 'reach', 'autoclick', 'exploit', 'grief', 'scam', 'toxic', 'ads', 'alt', 'other',
  'hacker', 'cheating', 'bug', 'duplication', 'abuse', 'player-report', 'other-issues'
]);
const NAME_RE = /^[A-Za-z0-9_]{3,16}$/;

const RANK_CATALOG = new Map([
  ['vip', { name: 'VIP', price: 10000 }],
  ['elite', { name: 'ELITE', price: 20000 }],
  ['hero', { name: 'HERO', price: 35000 }],
  ['legend', { name: 'LEGEND', price: 50000 }],
  ['titan', { name: 'TITAN', price: 75000 }],
  ['emperor', { name: 'EMPEROR', price: 100000 }]
]);
export function validateRankSelection(input) {
  const rankId = String(input?.rank ?? '').trim().toLowerCase();
  const catalogItem = RANK_CATALOG.get(rankId);
  const requestedName = String(input?.rankName ?? '').trim().toUpperCase();
  const requestedPrice = Number(input?.price);
  if (!catalogItem || requestedName !== catalogItem.name || requestedPrice !== catalogItem.price) throw new Error('Produk atau harga tidak valid.');
  return { rank: catalogItem.name, price: catalogItem.price };
}

const CONTROL_RE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;
export function cleanText(value, maxLength) {
  return String(value ?? '').replace(CONTROL_RE, '').replace(/<[^>]*>/g, '').trim().slice(0, maxLength);
}
export function validateReport(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('Invalid report payload.');
  const report = {
    reporter: cleanText(input.reporter, 16), suspect: cleanText(input.suspect, 16),
    category: cleanText(input.category ?? input.cat, 40).toLowerCase(),
    severity: cleanText(input.severity ?? input.sev, 20),
    title: cleanText(input.title, 100),
    description: cleanText(input.description ?? input.msg, 1200),
    evidence: cleanText(input.evidence, 500), extra: cleanText(input.extra, 180),
    occurredAt: cleanText(input.occurredAt ?? input.when, 40),
    evidenceTypes: Array.isArray(input.evidenceTypes ?? input.ev) ? (input.evidenceTypes ?? input.ev).slice(0, 8).map((v) => cleanText(v, 30)) : []
  };
  if (!NAME_RE.test(report.reporter)) throw new Error('Nama pelapor tidak valid.');
  if (report.suspect && !NAME_RE.test(report.suspect)) throw new Error('Username pemain tidak valid.');
  if (!report.category || !REPORT_CATEGORIES.has(report.category)) throw new Error('Kategori laporan tidak valid.');
  if (!report.title) throw new Error('Judul laporan wajib diisi.');
  if (report.description.length < 20) throw new Error('Deskripsi minimal 20 karakter.');
  if (report.evidence && !isSafeHttpUrl(report.evidence)) throw new Error('Link bukti harus berupa URL HTTPS atau HTTP yang valid.');
  if (report.occurredAt && Number.isNaN(Date.parse(report.occurredAt))) throw new Error('Waktu kejadian tidak valid.');
  return report;
}
export function validateOrder(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('Invalid order payload.');
  const order = {
    username: cleanText(input.username, 16), rank: cleanText(input.rankName ?? input.rank, 30),
    price: Number(input.price), method: cleanText(input.method || 'QRIS', 20),
    product: cleanText(input.product || input.rankName || input.rank, 50)
  };
  if (!NAME_RE.test(order.username)) throw new Error('Username Minecraft tidak valid.');
  if (!order.rank || order.rank.length > 30) throw new Error('Rank tidak valid.');
  if (!Number.isSafeInteger(order.price) || order.price < 1 || order.price > 100000000) throw new Error('Harga tidak valid.');
  return order;
}
export function isSafeHttpUrl(value) {
  try { const url = new URL(value); return ['http:', 'https:'].includes(url.protocol) && url.hostname.length > 0; }
  catch { return false; }
}
