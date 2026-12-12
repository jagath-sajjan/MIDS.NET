import { expect, test } from '@playwright/test';

const roomUrl = '/r?room=e2e-morse';
const roomKey = '37'.repeat(32);

test('two stations exchange Morse and a third station is rejected', async ({ browser }) => {
  const context = await browser.newContext();
  await context.addInitScript(() => {
    try {
      window.localStorage.setItem('mids.terms.v1', '1');
    } catch {
      return;
    }
  });

  const first = await context.newPage();
  const second = await context.newPage();
  await Promise.all([first.goto(roomUrl), second.goto(roomUrl)]);
  expect(await first.evaluate(() => window.location.hash)).toBe('');
  expect(await second.evaluate(() => window.location.hash)).toBe('');
  await expect(first.getByRole('heading', { name: 'join room' })).toBeVisible();

  await first.getByLabel('Room key').fill(roomKey);
  await second.getByLabel('Room key').fill(roomKey);
  await Promise.all([
    first.getByRole('button', { name: /join link/i }).click(),
    second.getByRole('button', { name: /join link/i }).click(),
  ]);
  await expect(first.getByRole('status')).toHaveText('KEY CONFIRMED');
  await expect(second.getByRole('status')).toHaveText('KEY CONFIRMED');

  await first.getByLabel(/enter a message to send as morse/i).fill('SOS');
  await first.getByRole('button', { name: 'SEND' }).click();
  await expect(
    second.locator('.room-entry--message').filter({ hasText: 'SOS' }).last(),
  ).toContainText('... --- ...');

  await second.getByLabel(/enter a message to send as morse/i).fill('OK');
  await second.getByRole('button', { name: 'SEND' }).click();
  await expect(
    first.locator('.room-entry--message').filter({ hasText: 'OK' }).last(),
  ).toContainText('--- -.-');

  const third = await context.newPage();
  await third.goto(roomUrl);
  expect(await third.evaluate(() => window.location.hash)).toBe('');
  await third.getByLabel('Room key').fill(roomKey);
  await third.getByRole('button', { name: /join link/i }).click();
  await expect(third.getByRole('status')).toHaveText('CHANNEL FULL / 1:1 LIMIT');
  await expect(first.getByRole('status')).toHaveText('KEY CONFIRMED');
  await expect(second.getByRole('status')).toHaveText('KEY CONFIRMED');

  await context.close();
});
