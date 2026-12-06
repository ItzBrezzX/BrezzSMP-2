import { ChannelType } from 'discord.js';

export const META_PREFIX = 'BREZZ_META:';
export function encodeMetadata(metadata) { return `${META_PREFIX}${Buffer.from(JSON.stringify(metadata)).toString('base64url')}`; }
export function decodeMetadata(message) {
  const footer = message.embeds?.[0]?.footer?.text || '';
  if (!footer.startsWith(META_PREFIX)) return null;
  try { return JSON.parse(Buffer.from(footer.slice(META_PREFIX.length), 'base64url').toString('utf8')); }
  catch { return null; }
}
export async function getTextChannel(client, channelId, expectedGuildId = null) {
  let channel;
  try { channel = await client.channels.fetch(channelId); }
  catch (error) { error.statusCode = 503; throw error; }
  if (!channel || ![ChannelType.GuildText, ChannelType.GuildAnnouncement].includes(channel.type) || (expectedGuildId && channel.guildId !== expectedGuildId)) { const error = new Error(`Configured channel ${channelId} is not a text channel in the configured Discord server.`); error.statusCode = 503; throw error; }
  return channel;
}
export async function findReportMessage(client, channelId, ticketId, guildId = null) {
  const channel = await getTextChannel(client, channelId, guildId);
  let before;
  while (true) {
    const batch = await channel.messages.fetch({ limit: 100, ...(before ? { before } : {}) });
    if (!batch.size) return null;
    const found = batch.find((message) => decodeMetadata(message)?.ticketId === ticketId);
    if (found) return found;
    if (batch.size < 100) return null;
    before = batch.last().id;
  }
}
export async function scanReports(client, channelId, guildId = null) {
  const channel = await getTextChannel(client, channelId, guildId);
  const records = [];
  let before;
  while (true) {
    const batch = await channel.messages.fetch({ limit: 100, ...(before ? { before } : {}) });
    if (!batch.size) break;
    for (const message of batch.values()) {
      const metadata = decodeMetadata(message);
      if (metadata?.ticketId) records.push({ message, metadata });
    }
    if (batch.size < 100) break;
    before = batch.last().id;
  }
  return records;
}
