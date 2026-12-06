import { loadConfig } from './config.js';
import { startBot } from './bot.js';

try {
  const config = loadConfig();
  await startBot(config);
} catch (error) {
  console.error(`BrezzSMP Bot startup failed: ${error.message}`);
  process.exitCode = 1;
}
