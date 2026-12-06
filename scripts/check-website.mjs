import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const scripts = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)].map((match) => match[1]).filter((value) => value.trim());
for (const [index, source] of scripts.entries()) {
  const result = spawnSync(process.execPath, ['--check', '-'], { input: source, encoding: 'utf8' });
  if (result.status !== 0) {
    process.stderr.write(`Website inline script ${index + 1} failed syntax validation.\n${result.stderr}`);
    process.exit(result.status || 1);
  }
}
console.log(`Validated ${scripts.length} inline website scripts.`);
