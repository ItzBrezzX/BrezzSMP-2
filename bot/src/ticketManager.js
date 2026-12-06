import { randomBytes } from 'node:crypto';

export function makeUniqueId(prefix, existing = new Set()) {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    const id = `${prefix}-${randomBytes(8).toString('hex').toUpperCase()}`;
    if (!existing.has(id)) return id;
  }
  throw new Error('Unable to generate a unique ID.');
}
