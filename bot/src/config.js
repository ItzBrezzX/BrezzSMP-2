import 'dotenv/config';

const required = [
  'DISCORD_BOT_TOKEN', 'DISCORD_CLIENT_ID', 'DISCORD_GUILD_ID',
  'DISCORD_REPORT_CHANNEL_ID', 'DISCORD_ORDER_CHANNEL_ID', 'DISCORD_STAFF_ROLE_ID', 'WEBSITE_ORIGIN'
];

export function loadConfig() {
  const missing = required.filter((key) => !process.env[key]?.trim());
  if (missing.length) throw new Error(`Missing environment variables: ${missing.join(', ')}`);
  const websiteOrigin = new URL(process.env.WEBSITE_ORIGIN).origin;
  return Object.freeze({
    token: process.env.DISCORD_BOT_TOKEN,
    clientId: process.env.DISCORD_CLIENT_ID,
    guildId: process.env.DISCORD_GUILD_ID,
    reportChannelId: process.env.DISCORD_REPORT_CHANNEL_ID,
    orderChannelId: process.env.DISCORD_ORDER_CHANNEL_ID,
    staffRoleId: process.env.DISCORD_STAFF_ROLE_ID,
    staffUserIds: new Set((process.env.DISCORD_STAFF_USER_IDS || '').split(',').map((v) => v.trim()).filter(Boolean)),
    websiteOrigin,
    port: Number(process.env.PORT || 3000),
    host: process.env.HOST || '0.0.0.0',
    rateLimitWindowMs: Number(process.env.RATE_LIMIT_WINDOW_MS || 60000),
    rateLimitMaxReports: Number(process.env.RATE_LIMIT_MAX_REPORTS || 3)
  });
}
