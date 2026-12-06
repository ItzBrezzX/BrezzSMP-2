import test from 'node:test';
import assert from 'node:assert/strict';
import { validateReport, validateOrder, validateRankSelection, cleanText } from '../src/validation.js';
import { makeUniqueId } from '../src/ticketManager.js';

test('valid report is normalized and accepted', () => {
  const report = validateReport({
    reporter: 'PlayerOne', suspect: 'Cheater123', category: 'fly', severity: 'high',
    title: 'Dugaan penggunaan fly', description: 'Pemain terlihat bergerak melayang di area spawn selama beberapa menit.',
    evidence: 'https://example.com/clip'
  });
  assert.equal(report.reporter, 'PlayerOne');
  assert.equal(report.title, 'Dugaan penggunaan fly');
});

test('report rejects unsupported category, missing title, short text, and unsafe URL', () => {
  const base = { reporter: 'PlayerOne', suspect: 'Cheater123', category: 'fly', title: 'Test report', description: 'Penjelasan yang cukup panjang untuk laporan pemain.' };
  assert.throws(() => validateReport({ ...base, category: 'unknown' }));
  assert.throws(() => validateReport({ ...base, title: '' }));
  assert.throws(() => validateReport({ ...base, description: 'short' }));
  assert.throws(() => validateReport({ ...base, evidence: 'javascript:alert(1)' }));
});

test('order validates Minecraft username and positive integer price', () => {
  const order = validateOrder({ username: 'PlayerOne', rank: 'VIP', price: 10000, method: 'QRIS' });
  assert.equal(order.price, 10000);
  assert.throws(() => validateOrder({ username: 'bad name', rank: 'VIP', price: 10000 }));
  assert.throws(() => validateOrder({ username: 'PlayerOne', rank: 'VIP', price: -10 }));
});

test('generated order IDs are unique against the supplied active set', () => {
  const used = new Set();
  const first = makeUniqueId('BRZO', used);
  used.add(first);
  const second = makeUniqueId('BRZO', used);
  assert.notEqual(first, second);
});

test('text sanitizer removes HTML tags and control characters', () => {
  assert.equal(cleanText('<script>alert(1)</script>safe\u0000text', 100), 'alert(1)safetext');
});

test('rank preparation rejects unknown products and client-modified prices', async () => {
  assert.throws(() => validateRankSelection({ rank: 'vip', rankName: 'VIP', price: 1 }));
  assert.throws(() => validateRankSelection({ rank: 'unknown', rankName: 'VIP', price: 10000 }));
  assert.deepEqual(validateRankSelection({ rank: 'vip', rankName: 'VIP', price: 10000 }), { rank: 'VIP', price: 10000 });
});
