import { EmbedBuilder } from 'discord.js';
import { makeUniqueId } from './ticketManager.js';
import { validateOrder, validateRankSelection } from './validation.js';
import { getTextChannel } from './storage.js';

const orderIds = new Set();
const reservations = new Map();
function makeOrderId() { const id = makeUniqueId('BRZO', orderIds); orderIds.add(id); return id; }
export function prepareOrder(input) {
  for (const [id, reservation] of reservations) if (reservation.expiresAt < Date.now()) reservations.delete(id);
  if (reservations.size >= 1000) throw new Error('Terlalu banyak invoice sementara. Coba lagi nanti.');
  const { rank, price } = validateRankSelection(input);
  const orderId = makeOrderId();
  reservations.set(orderId, { rank, price, expiresAt: Date.now() + 15 * 60 * 1000 });
  return { orderId, expiresAt: new Date(Date.now() + 15 * 60 * 1000).toISOString() };
}
export async function createOrder(client, config, input) {
  const order = validateOrder(input);
  const orderId = String(input.orderId || '');
  const reservation = reservations.get(orderId);
  if (!/^BRZO-[A-F0-9]{16}$/.test(orderId) || !reservation || reservation.expiresAt < Date.now() || reservation.rank !== order.rank || reservation.price !== order.price) throw new Error('ID pesanan tidak valid atau sudah kedaluwarsa. Silakan buka ulang form pembelian.');
  reservations.delete(orderId);
  const embed = new EmbedBuilder().setColor(0xD6A84F).setTitle(`PESANAN RANK BARU • ${orderId}`)
    .addFields(
      { name: 'Minecraft username', value: order.username, inline: true },
      { name: 'Rank / Produk', value: order.rank, inline: true },
      { name: 'Harga', value: `Rp${order.price.toLocaleString('id-ID')}`, inline: true },
      { name: 'Metode', value: order.method, inline: true },
      { name: 'Status pembayaran', value: 'MENUNGGU VERIFIKASI STAFF — BELUM DIBAYAR', inline: false }
    ).setFooter({ text: `BrezzSMP Store | ${orderId} | Notification only; payment must be verified manually.` }).setTimestamp();
  const channel = await getTextChannel(client, config.orderChannelId, config.guildId);
  const message = await channel.send({ embeds: [embed] });
  return { orderId, status: 'pending_verification', messageId: message.id };
}
