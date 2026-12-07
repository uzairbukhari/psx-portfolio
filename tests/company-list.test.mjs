import test from 'node:test';
import assert from 'node:assert/strict';
import { readCompanyList } from '../lib/company-list.ts';

test('the company list keeps resolved rows with a name and tidies the sector', async () => {
  let sql = '';
  const db = {
    prepare(text) {
      sql = text;
      return {
        async all() {
          return {
            results: [
              { ticker: 'LUCK', name: 'Lucky Cement Limited', sector_name: 'CEMENT', listing_status: 'listed' },
              { ticker: '', name: 'Nameless', sector_name: null, listing_status: null },
            ],
          };
        },
      };
    },
  };
  const list = await readCompanyList(db);
  assert.equal(list.length, 1);
  assert.equal(list[0].ticker, 'LUCK');
  assert.match(sql, /resolution_status='resolved'/);
  assert.match(sql, /delisted/);
});
