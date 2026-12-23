import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// These modules are bundled into the native apps (mobile/ reads ../lib), so they
// must stay free of the Workers runtime, Next.js and DOM-only imports.
const SHARED = [
  'api-types',
  'analytics-events',
  'error-codes',
  'analytics-diff',
  'portfolio',
  'money-display',
  'allocation-targets',
  'portfolio-account',
  'zakat',
  'account-overview',
  'insights',
  'asset-reports',
  'performance',
  'portfolio-reports',
  'allocation',
  'psx-calendar',
  'psx-payouts',
  'notifications',
  'notification-actions',
  'dividend-sync',
  'dividend-auto',
  'dividend-history',
  'targets',
  'monthly-picks-flow',
  'price-history',
  'user-error',
  'ahl-import',
  'cdc-import',
  'monthly-picks',
  'monthly-picks-allocation',
  'monthly-picks-progress',
  'market-meta',
  'api-validate',
  'portfolio-counts',
  'security-catalog',
  'face-values',
  'ipo-offers',
  'import-splits',
  'quote-job-types',
  'quote-refresh-client',
  'import-refresh',
  'picks-local',
  'picks-run',
  'public-analysis-types',
  'monthly-picks-ai',
  'company-facts',
  'facts-benchmarks',
  'picks-track',
  'market-watch',
  'vault-crypto',
  'vault-client',
  'vault-backup',
  'portfolio-view',
  'assets',
  'plans',
  'sip-blueprint',
  'sip-scenarios',
  'fund-payouts',
  'funds',
  'mufap',
  'metal-rates',
  'currency',
  'fx-rates',
  'public-data-client',
  'psx-market',
  'psx-quotes',
  'psx-fetch',
  'company-enrichment',
  'company-directory',
  'quote-merge',
  // Read by the phone's engine for the Company page and the SIP Blueprint.
  'company-stats',
  'company-view',
  'sip-blueprint-data',
  'pk-benchmarks',
  'account-performance',
  'account-performance-inputs',
  'income-forecast',
  'micro-insights',
  'fees',
  'bonus-issues',
  'cash',
];
const FORBIDDEN = /from\s+['"](cloudflare:|next\/|@\/|react-dom|node:)/;

for (const name of SHARED) {
  test(`lib/${name}.ts stays portable to the mobile app`, () => {
    const source = readFileSync(new URL(`../lib/${name}.ts`, import.meta.url), 'utf8');
    for (const line of source.split('\n')) {
      assert.ok(!FORBIDDEN.test(line), `forbidden import in lib/${name}.ts: ${line.trim()}`);
      const local = /from\s+['"](\.[^'"]+)['"]/.exec(line);
      if (local) {
        const target = local[1].replace(/^\.\//, '').replace(/\.ts$/, '');
        assert.ok(SHARED.includes(target) || ['psx-payouts', 'psx-calendar'].includes(target), `lib/${name}.ts imports lib/${target}, which is not in the shared list`);
      }
    }
  });
}
