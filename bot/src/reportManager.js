import {
  ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder
} from 'discord.js';
import { randomBytes } from 'node:crypto';
import { cleanText, validateReport } from './validation.js';
import { encodeMetadata, decodeMetadata, getTextChannel, scanReports, findReportMessage } from './storage.js';

const DELETE_AFTER_MS = 5 * 60 * 1000;
const STATUS_LABELS = { pending: 'MENUNGGU DITERIMA', accepted: 'DITERIMA', reviewing: 'DITINJAU', decided: 'KEPUTUSAN DIBUAT', done: 'SELESAI' };
const locks = new Set();
const existingTickets = new Set();
const publicCache = new Map();
const messageRefs = new Map();
const categoryLabels = {
  killaura: 'Killaura', fly: 'Fly / Speed', xray: 'X-Ray', reach: 'Reach', autoclick: 'Auto-Clicker', exploit: 'Bug / Exploit',
  grief: 'Griefing', scam: 'Scam', toxic: 'Toxic Chat', ads: 'Iklan Server', alt: 'Ban Evasion', other: 'Lainnya',
  hacker: 'Hacker / Cheating', cheating: 'Hacker / Cheating', bug: 'Bug', duplication: 'Duplication', abuse: 'Abuse',
  'player-report': 'Player Report', 'other-issues': 'Other Issues'
};

function createTicketId() {
  const alphabet = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  for (let tries = 0; tries < 100; tries += 1) {
    const value = [...randomBytes(8)].map((byte) => alphabet[byte % alphabet.length]).join('').slice(0, 5);
    const id = `BRZ-${value}`;
    if (!existingTickets.has(id)) { existingTickets.add(id); return id; }
  }
  throw new Error('Could not create a unique ticket ID.');
}
function metadataFor(report, ticketId) {
  const now = new Date().toISOString();
  return { version: 1, ticketId, createdAt: now, updatedAt: now, status: 'pending', acceptedAt: null, reviewingAt: null, decisionAt: null, doneAt: null, deleteAt: null, decision: null, staffHistory: [] };
}
function makeEmbed(report, meta) {
  const embed = new EmbedBuilder().setColor(meta.status === 'done' ? 0x777777 : 0xE05A5A)
    .setTitle(`LAPORAN PEMAIN • ${meta.ticketId}`)
    .setDescription(report.description.slice(0, 4000))
    .addFields(
      { name: 'Pelapor', value: report.reporter || 'Tidak disebutkan', inline: true },
      { name: 'Pemain dilaporkan', value: report.suspect || 'Tidak disebutkan', inline: true },
      { name: 'Kategori', value: categoryLabels[report.category] || report.category, inline: true },
      { name: 'Tingkat', value: report.severity || 'Tidak ditentukan', inline: true },
      { name: 'Judul', value: report.title || 'Laporan pemain', inline: false },
      { name: 'Jenis bukti', value: report.evidenceTypes?.length ? report.evidenceTypes.join(', ') : 'Tidak disebutkan', inline: true },
      { name: 'Waktu kejadian', value: report.occurredAt || 'Tidak disebutkan', inline: true },
      { name: 'Bukti', value: report.evidence || 'Tidak disertakan', inline: false },
      { name: 'Info tambahan', value: report.extra || '—', inline: true },
      { name: 'Status', value: STATUS_LABELS[meta.status] || meta.status, inline: true },
      { name: 'Keputusan', value: meta.decision ? `${meta.decision.outcome}\n${meta.decision.message}`.slice(0, 1024) : 'Belum ada keputusan', inline: false }
    )
    .setFooter({ text: encodeMetadata(meta) }).setTimestamp(new Date(meta.createdAt));
  return embed;
}
function makeButtons(meta) {
  const disabled = meta.status === 'done';
  return [new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId(`report:accept:${meta.ticketId}`).setLabel('TERIMA LAPORAN').setStyle(ButtonStyle.Primary).setDisabled(disabled || meta.status !== 'pending'),
    new ButtonBuilder().setCustomId(`report:review:${meta.ticketId}`).setLabel('MULAI TINJAU').setStyle(ButtonStyle.Secondary).setDisabled(disabled || meta.status !== 'accepted'),
    new ButtonBuilder().setCustomId(`report:decision:${meta.ticketId}:sanction`).setLabel('BERI SANKSI').setStyle(ButtonStyle.Danger).setDisabled(disabled || meta.status !== 'reviewing'),
    new ButtonBuilder().setCustomId(`report:decision:${meta.ticketId}:none`).setLabel('TIDAK ADA SANKSI').setStyle(ButtonStyle.Secondary).setDisabled(disabled || meta.status !== 'reviewing')
  ), new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId(`report:done:${meta.ticketId}`).setLabel('DONE').setStyle(ButtonStyle.Success).setDisabled(disabled || meta.status !== 'decided')
  )];
}
async function updateMessage(message, report, meta) {
  await message.edit({ embeds: [makeEmbed(report, meta)], components: makeButtons(meta) });
}
export async function createReport(client, config, payload) {
  const report = validateReport(payload);
  const ticketId = createTicketId();
  const meta = metadataFor(report, ticketId);
  const channel = await getTextChannel(client, config.reportChannelId, config.guildId);
  const message = await channel.send({ embeds: [makeEmbed(report, meta)], components: makeButtons(meta) });
  publicCache.set(ticketId, publicRecord(meta, message.embeds[0]));
  messageRefs.set(ticketId, message.id);
  return { ticketId, status: 'pending', createdAt: meta.createdAt, messageId: message.id };
}
export async function restoreReportState(client, config, scheduler) {
  const records = await scanReports(client, config.reportChannelId, config.guildId);
  publicCache.clear();
  messageRefs.clear();
  for (const { message, metadata } of records) {
    existingTickets.add(metadata.ticketId);
    publicCache.set(metadata.ticketId, publicRecord(metadata, message.embeds[0]));
    messageRefs.set(metadata.ticketId, message.id);
    if (metadata.status === 'done' && metadata.deleteAt) scheduler.schedule(metadata.ticketId, message.id, metadata.deleteAt);
  }
  return records.length;
}
export async function processReportAction(interaction, config, action, ticketId, decisionType = null) {
  if (locks.has(ticketId)) throw new Error('Ticket sedang diproses staff lain. Coba lagi sebentar.');
  locks.add(ticketId);
  try {
    const channel = await getTextChannel(interaction.client, config.reportChannelId, config.guildId);
    const messageId = interaction.message?.id;
    const message = messageId ? await channel.messages.fetch(messageId).catch(() => null) : await findReportMessage(interaction.client, config.reportChannelId, ticketId, config.guildId);
    if (!message) throw new Error('Pesan ticket tidak ditemukan atau sudah dihapus.');
    const meta = decodeMetadata(message);
    if (!meta || meta.ticketId !== ticketId) throw new Error('Metadata ticket tidak valid.');
    const report = extractReport(message);
    const now = new Date().toISOString();
    if (action === 'accept') {
      if (meta.status !== 'pending') throw new Error('Laporan hanya dapat diterima satu kali.');
      meta.status = 'accepted'; meta.acceptedAt = now;
    } else if (action === 'review') {
      if (meta.status !== 'accepted') throw new Error('Terima laporan terlebih dahulu; ticket ini sudah ditinjau atau belum diterima.');
      meta.status = 'reviewing'; meta.reviewingAt = now;
    } else if (action === 'decision') {
      if (meta.status !== 'reviewing') throw new Error('Laporan harus berstatus ditinjau sebelum keputusan.');
      if (meta.decision) throw new Error('Keputusan ticket sudah dibuat.');
      meta.status = 'decided'; meta.decisionAt = now;
      meta.decision = { outcome: decisionType === 'sanction' ? 'SANKSI DIBERIKAN' : 'TIDAK ADA SANKSI', message: cleanText(interaction.fields.getTextInputValue('decision_message'), 900), penalty: decisionType === 'sanction' ? cleanText(interaction.fields.getTextInputValue('penalty_type'), 100) : null, staffId: interaction.user.id, staffTag: interaction.user.tag, decidedAt: now };
      if (!meta.decision.message) throw new Error('Pesan keputusan wajib diisi.');
      if (decisionType === 'sanction' && !meta.decision.penalty) throw new Error('Jenis hukuman wajib diisi.');
    } else if (action === 'done') {
      if (meta.status !== 'decided') throw new Error('Buat keputusan sebelum menandai DONE.');
      meta.status = 'done'; meta.doneAt = now; meta.deleteAt = new Date(Date.now() + DELETE_AFTER_MS).toISOString();
    }
    meta.updatedAt = now;
    meta.staffHistory.push({ action, staffId: interaction.user.id, staffTag: interaction.user.tag, at: now });
    await updateMessage(message, report, meta);
    publicCache.set(ticketId, publicRecord(meta, message.embeds[0]));
    messageRefs.set(ticketId, message.id);
    return { meta, message, scheduleDeletion: action === 'done' };
  } finally { locks.delete(ticketId); }
}
function extractReport(message) {
  const embed = message.embeds[0];
  const get = (name) => embed.fields?.find((field) => field.name === name)?.value || '';
  return { reporter: get('Pelapor'), suspect: get('Pemain dilaporkan'), category: get('Kategori'), severity: get('Tingkat'), title: get('Judul'), description: embed.description || '', evidence: get('Bukti'), evidenceTypes: get('Jenis bukti').split(', ').filter(Boolean), occurredAt: get('Waktu kejadian'), extra: get('Info tambahan') };
}
export async function getPublicReport(client, config, ticketId) {
  return publicCache.get(ticketId) || null;
}
export async function listPublicReports(client, config) {
  return [...publicCache.values()].filter((record) => record.status !== 'done');
}
export function removePublicReport(ticketId) { publicCache.delete(ticketId); messageRefs.delete(ticketId); }
export async function reconcileReportCache(client, config) {
  const channel = await getTextChannel(client, config.reportChannelId, config.guildId);
  for (const [ticketId, messageId] of messageRefs) {
    try {
      const message = await channel.messages.fetch(messageId);
      const metadata = decodeMetadata(message);
      if (!metadata || metadata.ticketId !== ticketId) removePublicReport(ticketId);
      else publicCache.set(ticketId, publicRecord(metadata, message.embeds[0]));
    } catch (error) {
      if (error.status === 404 || error.code === 10008) removePublicReport(ticketId);
      else throw error;
    }
  }
}
function publicRecord(meta, embed) {
  return { ticketId: meta.ticketId, status: meta.status, createdAt: meta.createdAt, updatedAt: meta.updatedAt, acceptedAt: meta.acceptedAt, reviewingAt: meta.reviewingAt, decisionAt: meta.decisionAt, doneAt: meta.doneAt, decision: meta.decision ? { outcome: meta.decision.outcome, message: meta.decision.message, penalty: meta.decision.penalty } : null, category: embed.fields?.find((field) => field.name === 'Kategori')?.value || 'Laporan' };
}
export async function deleteDoneMessage(client, config, messageId, ticketId) {
  const channel = await getTextChannel(client, config.reportChannelId, config.guildId);
  const message = await channel.messages.fetch(messageId).catch(() => null);
  if (!message) { removePublicReport(ticketId); return { deleted: true, alreadyMissing: true }; }
  const meta = decodeMetadata(message);
  if (!meta || meta.ticketId !== ticketId || meta.status !== 'done' || !meta.deleteAt || Date.parse(meta.deleteAt) > Date.now()) return { deleted: false, skipped: true };
  await message.delete();
  removePublicReport(ticketId);
  return { deleted: true, alreadyMissing: false };
}
export const getDeleteDelay = () => DELETE_AFTER_MS;
