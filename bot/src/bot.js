import { Client, GatewayIntentBits, Partials } from 'discord.js';
import { onReady } from './events/ready.js';
import { handleInteraction } from './interactionHandlers.js';
import { DeletionScheduler } from './scheduler.js';
import { restoreReportState, reconcileReportCache } from './reportManager.js';
import { createApi } from './api.js';

export async function startBot(config) {
  const client = new Client({
    intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMessages],
    partials: [Partials.Channel, Partials.Message]
  });
  const scheduler = new DeletionScheduler(client, config);
  client.on('interactionCreate', (interaction) => handleInteraction(interaction, config, scheduler).catch((error) => console.error('Interaction handler error:', error.message)));

  const ready = new Promise((resolve) => client.once('ready', resolve));
  await client.login(config.token);
  await ready;
  onReady(client);

  const restoredCount = await restoreReportState(client, config, scheduler);
  console.log(`Restored ${restoredCount} report records from Discord.`);
  const reconcileTimer = setInterval(() => reconcileReportCache(client, config).catch((error) => console.error('Report cache reconciliation failed:', error.message)), 60_000);
  reconcileTimer.unref?.();

  const app = createApi(client, config);
  const server = app.listen(config.port, config.host, () => console.log(`BrezzSMP API listening on ${config.host}:${config.port}`));
  const shutdown = async () => {
    scheduler.stop();
    clearInterval(reconcileTimer);
    server.close();
    client.destroy();
    process.exit(0);
  };
  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
  return { client, server, scheduler };
}
