import { expect, test } from './fixtures';

// The parts of the shell and the tools that are not one page's own content.
test('command palette: Ctrl K finds a page and opens it from the keyboard', async ({ app }) => {
  await app.keyboard.press('Control+k');
  const palette = app.getByRole('dialog');
  await expect(palette).toBeVisible();
  await app.keyboard.type('rebal');
  await app.keyboard.press('Enter');
  await expect(app).toHaveURL(/\/rebalance$/);
  await expect(app.getByText('Target mix').first()).toBeVisible();
});

test('hide balances covers every amount on the dashboard and stays after a reload', async ({ app }) => {
  const page = app.locator('.pages');
  await expect(page.getByText(/Rs\s?\d/).first()).toBeVisible();
  await app.getByRole('button', { name: 'Hide balances' }).click();
  await expect(page.getByText(/Rs\s?\d/)).toHaveCount(0);
  await app.reload();
  await expect(page.getByText('••••').first()).toBeVisible({ timeout: 60_000 });
  await app.getByRole('button', { name: 'Show balances' }).click();
  await expect(page.getByText(/Rs\s?\d/).first()).toBeVisible();
});

test('holdings table: search narrows it and a column header sorts it', async ({ app }) => {
  await app.goto('/holdings');
  const rows = app.locator('.dt tbody tr');
  await expect(rows).toHaveCount(24, { timeout: 60_000 });
  await app.getByPlaceholder('Search holdings').fill('bank');
  await expect.poll(async () => rows.count()).toBeLessThan(24);
  await app.getByPlaceholder('Search holdings').fill('');
  const header = app.getByRole('columnheader', { name: /Holding/ });
  await header.getByRole('button').click();
  await expect(header).toHaveAttribute('aria-sort', /ascending|descending/);
});

test('rebalancing: changing a target changes the trades', async ({ app }) => {
  await app.goto('/rebalance');
  const table = app.getByRole('table', { name: 'Asset classes against their targets' });
  await expect(table).toBeVisible({ timeout: 60_000 });
  await app.getByRole('button', { name: 'As it is now' }).click();
  await expect(table.getByText('Hold').first()).toBeVisible();
  await app.getByRole('button', { name: 'Growth', exact: true }).click();
  await expect(table.getByText(/^Buy/).first()).toBeVisible();
  await expect(table.getByText(/^Sell/).first()).toBeVisible();
});

test('quick entry reads a typed trade and shows what it does before saving', async ({ app }) => {
  await app.getByRole('button', { name: /Add transaction/ }).first().click();
  const dialog = app.getByRole('dialog', { name: 'Add transaction' });
  await dialog.getByRole('button', { name: 'Type or paste' }).click();
  await dialog.getByLabel('Transaction portfolio').selectOption({ label: 'AHL Core' });
  await dialog.getByRole('textbox').first().fill('buy 100 FCCL at 50');
  const rows = dialog.getByRole('list', { name: 'What will be saved' });
  await expect(rows.getByText(/FCCL/).first()).toBeVisible();
  await dialog.getByRole('textbox').first().fill('sell 99999 FCCL at 50');
  await expect(dialog.getByRole('button', { name: /^Save/ })).toBeDisabled();
  await app.keyboard.press('Escape');
});
