import { ModalBuilder, TextInputBuilder, TextInputStyle, ActionRowBuilder } from 'discord.js';
import { isStaff } from './permissions.js';
import { processReportAction } from './reportManager.js';

function decisionModal(ticketId, decisionType) {
  const modal = new ModalBuilder().setCustomId(`reportmodal:${decisionType}:${ticketId}`).setTitle(decisionType === 'sanction' ? 'Keputusan: Beri Sanksi' : 'Keputusan: Tidak Ada Sanksi');
  if (decisionType === 'sanction') {
    modal.addComponents(new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('penalty_type').setLabel('Jenis hukuman').setStyle(TextInputStyle.Short).setMaxLength(100).setRequired(true).setPlaceholder('Contoh: Peringatan / Ban sementara')));
  }
  modal.addComponents(new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('decision_message').setLabel(decisionType === 'sanction' ? 'Pesan untuk pelapor' : 'Alasan tidak ada sanksi').setStyle(TextInputStyle.Paragraph).setMaxLength(900).setRequired(true)));
  return modal;
}
export async function handleInteraction(interaction, config, scheduler) {
  if (!interaction.isButton() && !interaction.isModalSubmit()) return;
  const customId = interaction.customId;
  if (customId.startsWith('report:') || customId.startsWith('reportmodal:')) {
    if (!isStaff(interaction, config)) {
      const response = { content: 'Kamu tidak memiliki izin staff untuk mengelola laporan.', ephemeral: true };
      if (interaction.deferred || interaction.replied) await interaction.followUp(response); else await interaction.reply(response);
      return;
    }
  }
  if (interaction.isButton()) {
    const match = customId.match(/^report:(accept|review|decision|done):(BRZ-[A-Z0-9]{5})(?::(sanction|none))?$/);
    if (!match) return;
    const [, action, ticketId, decisionType] = match;
    if (action === 'decision') { await interaction.showModal(decisionModal(ticketId, decisionType)); return; }
    await interaction.deferReply({ ephemeral: true });
    try {
      const result = await processReportAction(interaction, config, action, ticketId);
      if (result.scheduleDeletion) scheduler.schedule(ticketId, result.message.id, result.meta.deleteAt);
      await interaction.editReply(action === 'done' ? 'Laporan selesai. Pesan Discord dijadwalkan dihapus 5 menit dari sekarang.' : 'Status laporan berhasil diperbarui.');
    } catch (error) { await interaction.editReply(`Tidak dapat memproses ticket: ${error.message}`); }
    return;
  }
  if (interaction.isModalSubmit()) {
    const match = customId.match(/^reportmodal:(sanction|none):(BRZ-[A-Z0-9]{5})$/);
    if (!match) return;
    const [, decisionType, ticketId] = match;
    await interaction.deferReply({ ephemeral: true });
    try {
      await processReportAction(interaction, config, 'decision', ticketId, decisionType);
      await interaction.editReply('Keputusan staff berhasil disimpan dan ditampilkan pada ticket.');
    } catch (error) { await interaction.editReply(`Keputusan gagal disimpan: ${error.message}`); }
  }
}
