import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { sha256 } from '../lib/sha256.ts';
import { parseAhlLedgerText, parseAhlLedgerTextSync } from '../lib/ahl-ledger-pdf.ts';

test('the plain SHA-256 matches Node for short, block-edge and long input', () => {
  for (const n of [0, 1, 55, 56, 63, 64, 65, 119, 120, 1000]) {
    const bytes = new Uint8Array(n).map((_, i) => (i * 7 + 3) % 256);
    assert.equal(Buffer.from(sha256(bytes)).toString('hex'), createHash('sha256').update(bytes).digest('hex'), `length ${n}`);
  }
});

test('the sync AHL parse gives the same statement as the async one', async () => {
  const { buildLedgerPdf, entries, extractLikeBrowser } = await import('./helpers/ahl-ledger-fixture.mjs');
  const { text } = await extractLikeBrowser(buildLedgerPdf(entries()).bytes);
  assert.deepEqual(parseAhlLedgerTextSync(text), await parseAhlLedgerText(text));
});
