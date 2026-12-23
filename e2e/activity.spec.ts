import { expect, isLocal, pageText, test } from './fixtures';

test('activity timeline: filters, voided entries and expected dividends', async ({ app }) => {
  await app.goto('/activity');
  await expect(app.getByPlaceholder('Search ticker or company')).toBeVisible({ timeout: 60_000 });
  for (const filter of ['Buys', 'Sells', 'Dividends', 'Splits', 'Other assets']) await expect(app.getByRole('button', { name: filter }).first()).toBeVisible();
  await expect(app.getByLabel(/Voided \(\d+\)/)).toBeVisible();
  // Seeded: OGDC and MEBL. The matching public OGDC announcement must not add a duplicate (local fixtures only).
  if (isLocal) await expect(app.getByText('Expected dividend')).toHaveCount(2);
  expect(await pageText(app)).toContain('Expected dividend');
});

test('notifications history: read, unread and cleared', async ({ app }) => {
  await app.goto('/notifications');
  await expect(app.getByText(/Everything from your portfolio/)).toBeVisible({ timeout: 60_000 });
  const filters = app.getByRole('tablist', { name: 'Filter notifications' });
  // Seeded: 4 notifications (2 unread, 1 cleared), plus the 2 the fixture announcements add on opening. Staging may add
  // real announcements on top, so exact counts are local only.
  if (isLocal) {
    await expect(filters.getByRole('tab', { name: /All/ })).toContainText('6');
    await expect(filters.getByRole('tab', { name: /Unread/ })).toContainText('4');
  }
  await expect(filters.getByRole('tab', { name: /Cleared/ })).toContainText('1');
});
