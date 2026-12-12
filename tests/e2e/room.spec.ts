import { expect, test } from '@playwright/test';

const netSecret = 'AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8';
const netUrl = `/r#${netSecret}`;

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
  await Promise.all([first.goto(netUrl), second.goto(netUrl)]);
  expect(await first.evaluate(() => window.location.hash)).toBe('');
  expect(await second.evaluate(() => window.location.hash)).toBe('');
  await expect(first.getByRole('status')).toHaveText('ENC OK');
  await expect(second.getByRole('status')).toHaveText('ENC OK');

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

  await first.getByRole('button', { name: 'LIGHT' }).click();
  await expect(second.getByRole('button', { name: 'LIGHT' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await first.getByLabel('enter text to send via light').fill('HELLO VIA LIGHT');
  await first.getByRole('button', { name: 'SEND' }).click();
  const lightMessage = second
    .locator('.room-entry--message')
    .filter({ hasText: 'HELLO VIA LIGHT' })
    .last();
  await expect(lightMessage).toContainText('LIGHT');
  await expect(lightMessage).toContainText(
    '.... . .-.. .-.. --- / ...- .. .- / .-.. .. --. .... -',
  );
  await expect(lightMessage.locator('.room-light-dot').first()).toBeVisible();
  await expect(lightMessage.locator('.room-light-dash').first()).toBeVisible();
  await expect(lightMessage.locator('.room-light-interval').first()).toBeVisible();
  await expect(lightMessage.locator('canvas.room-light-animation')).toBeVisible();

  await first.getByRole('button', { name: 'TAP', exact: true }).click();
  await expect(second.getByRole('button', { name: 'TAP', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  const tapKey = first.getByRole('button', { name: 'Tap key (hold for dot or dash)' });
  await tapKey.click();
  await tapKey.click();
  await tapKey.click();
  await first.getByRole('button', { name: 'SEND TAP' }).click();
  const tapMessage = second.locator('.room-entry--message').filter({ hasText: 'TAP' }).last();
  await expect(tapMessage).toContainText('S');
  await expect(tapMessage).toContainText('...');

  await first.getByRole('button', { name: 'VOICE' }).click();
  await first.getByLabel('enter text to send via voice').fill('VOICE CHECK');
  await first.getByRole('button', { name: 'SEND' }).click();
  const voiceMessage = second
    .locator('.room-entry--message')
    .filter({ hasText: 'VOICE CHECK' })
    .last();
  await expect(voiceMessage).toContainText('VOICE');

  const third = await context.newPage();
  await third.goto(netUrl);
  expect(await third.evaluate(() => window.location.hash)).toBe('');
  await expect(third.getByRole('status')).toHaveText('NET FULL');
  await expect(first.getByRole('status')).toHaveText('ENC OK');
  await expect(second.getByRole('status')).toHaveText('ENC OK');

  await context.close();
});
