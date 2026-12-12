/* SPDX-FileCopyrightText: 2026 MIDS contributors */
/* SPDX-License-Identifier: GPL-3.0-only */
import { expect, test, type Browser } from '@playwright/test';

const netSecret = 'AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8';
const netUrl = `/r#${netSecret}`;

async function isolatedContext(browser: Browser) {
  const context = await browser.newContext();
  await context.addInitScript(() => {
    try {
      window.localStorage.setItem('mids.terms.v1', '1');
    } catch {
      return;
    }
  });
  return context;
}

test('two stations exchange Morse and a third station is rejected', async ({ browser }) => {
  const context = await isolatedContext(browser);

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
  await first.getByLabel(/enter a message to send as morse/i).fill('HELLO VIA LIGHT');
  await first.getByRole('button', { name: 'SEND' }).click();
  const lightMessage = second
    .locator('.room-entry--message')
    .filter({ hasText: 'HELLO VIA LIGHT' })
    .last();
  await expect(lightMessage).toContainText('MORSE');
  await expect(lightMessage).toContainText(
    '.... . .-.. .-.. --- / ...- .. .- / .-.. .. --. .... -',
  );
  await expect(lightMessage.locator('.room-light-dot').first()).toBeVisible();
  await expect(lightMessage.locator('.room-light-dash').first()).toBeVisible();
  await expect(lightMessage.locator('.room-light-interval').first()).toBeVisible();
  await expect(lightMessage.locator('canvas.room-light-animation')).toBeVisible();

  await first.getByRole('button', { name: 'TEXT', exact: true }).click();
  await expect(second.getByRole('button', { name: 'TEXT', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await first.getByRole('button', { name: 'TAP', exact: true }).click();
  await expect(first.getByRole('button', { name: 'TAP', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  const tapKey = first.getByRole('button', { name: 'Tap key (hold for dot or dash)' });
  await tapKey.click();
  await tapKey.click();
  await tapKey.click();
  await first.getByRole('button', { name: 'SEND TAP' }).click();
  const tapMessage = second.locator('.room-entry--message').filter({ hasText: 'S' }).last();
  await expect(tapMessage).toContainText('MORSE');
  await expect(tapMessage).toContainText('...');

  await first.getByRole('button', { name: 'TYPE', exact: true }).click();
  await first.getByRole('button', { name: 'VOICE' }).click();
  await expect(second.getByRole('button', { name: 'VOICE' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(second.locator('.console-status-strip')).toContainText('OUTPUT VOICE');
  await first.getByLabel(/enter a message to send as morse/i).fill('VOICE CHECK');
  await first.getByRole('button', { name: 'SEND' }).click();
  const voiceMessage = second
    .locator('.room-entry--message')
    .filter({ hasText: 'VOICE CHECK' })
    .last();
  await expect(voiceMessage).toContainText('MORSE');

  await first.getByRole('button', { name: 'CAESAR' }).click();
  await expect(second.getByRole('button', { name: 'CAESAR' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  const shiftKey = first.getByLabel('SHIFT KEY');
  await shiftKey.fill('5');
  await shiftKey.press('Enter');
  await expect(second.getByLabel('SHIFT KEY')).toHaveValue('5');
  await first.getByLabel(/enter a message to send as caesar/i).fill('ABC');
  await first.getByRole('button', { name: 'SEND' }).click();
  const caesarMessage = second.locator('.room-entry--message').filter({ hasText: 'ABC' }).last();
  await expect(caesarMessage).toContainText('FGH');

  await first.waitForTimeout(1000);
  await first.getByRole('button', { name: 'VIGENERE' }).click();
  await expect(second.getByRole('button', { name: 'VIGENERE' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  const keyWord = first.getByLabel('KEY WORD');
  await keyWord.fill('LEMON');
  await keyWord.press('Enter');
  await expect(second.getByLabel('KEY WORD')).toHaveValue('LEMON');
  await first.getByLabel(/enter a message to send as vigenere/i).fill('ATTACKATDAWN');
  await first.getByRole('button', { name: 'SEND' }).click();
  const vigenereMessage = second
    .locator('.room-entry--message')
    .filter({ hasText: 'ATTACKATDAWN' })
    .last();
  await expect(vigenereMessage).toContainText('LXFOPVEFRNHR');

  await first.getByLabel(/enter a message to send as vigenere/i).fill('/report');
  await first.getByRole('button', { name: 'SEND' }).click();
  const reportDialog = first.getByRole('dialog', { name: 'ABUSE REPORT' });
  await expect(reportDialog).toBeVisible();
  await expect(reportDialog.getByRole('textbox', { name: 'Report preview' })).toHaveValue(
    /TRANSCRIPT: OMITTED/,
  );
  await expect(reportDialog.getByRole('link', { name: 'OPEN EMAIL' })).toHaveAttribute(
    'href',
    /^mailto:ABUSE_EMAIL/,
  );
  await reportDialog.getByLabel('Include the last 20 decrypted lines (off by default)').check();
  await expect(reportDialog.getByRole('textbox', { name: 'Report preview' })).toHaveValue(
    /ATTACKATDAWN/,
  );
  await reportDialog.getByRole('button', { name: 'CLOSE' }).click();

  const third = await context.newPage();
  await third.goto(netUrl);
  expect(await third.evaluate(() => window.location.hash)).toBe('');
  await expect(third.getByRole('status')).toHaveText('NET FULL');
  await expect(first.getByRole('status')).toHaveText('ENC OK');
  await expect(second.getByRole('status')).toHaveText('ENC OK');

  await context.close();
});

test('status halt blocks establishing and joining a net', async ({ browser }) => {
  const context = await isolatedContext(browser);
  await context.route('**/status.json', (route) =>
    route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({ halt: true, message: 'scheduled maintenance' }),
    }),
  );
  const page = await context.newPage();
  await page.goto('/');
  await expect(page.getByRole('alert')).toContainText('SERVICE SUSPENDED');
  await expect(page.getByRole('button', { name: 'SERVICE SUSPENDED' })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'JOIN NET' })).toBeDisabled();

  await page.goto(netUrl);
  expect(await page.evaluate(() => window.location.hash)).toBe('');
  await expect(page.getByRole('heading', { name: 'SERVICE SUSPENDED' })).toBeVisible();
  await expect(page.getByLabel(/enter a message/i)).toHaveCount(0);
  await context.close();
});

test('status checks fail open when the public document is unavailable', async ({ browser }) => {
  const context = await isolatedContext(browser);
  await context.route('**/status.json', (route) => route.fulfill({ status: 503 }));
  const page = await context.newPage();
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'ESTABLISH NET' })).toBeEnabled();
  await expect(page.getByRole('button', { name: 'JOIN NET' })).toBeEnabled();
  await context.close();
});

test('brand route explains trademark boundaries and separate licenses', async ({ browser }) => {
  const context = await isolatedContext(browser);
  const page = await context.newPage();
  await page.goto('/brand');
  await expect(page.getByRole('heading', { name: 'brand and trademarks' })).toBeVisible();
  await expect(
    page.getByText(
      /copyright licenses for code and documentation do not grant rights to these marks/i,
    ),
  ).toBeVisible();
  await expect(
    page.getByText(/source code is GPL-3\.0-only; documentation is CC BY-SA 4\.0/i),
  ).toBeVisible();
  await context.close();
});

test('terms privacy and abuse pages disclose limits and require legal review', async ({
  browser,
}) => {
  const context = await isolatedContext(browser);
  const page = await context.newPage();
  await page.goto('/terms');
  await expect(page.getByText('DRAFT / LEGAL REVIEW REQUIRED')).toBeVisible();
  await expect(
    page.getByText(/not certified for military or government communications/i),
  ).toBeVisible();
  await expect(page.getByText(/aggregate liability for a claim is limited/i)).toBeVisible();

  await page.goto('/privacy');
  await expect(page.getByText('DRAFT / LEGAL REVIEW REQUIRED')).toBeVisible();
  await expect(page.getByText(/realtime provider receives a derived topic/i)).toBeVisible();
  await expect(
    page.getByText(/does not control provider logging or retention periods/i),
  ).toBeVisible();

  await page.goto('/abuse');
  await expect(page.getByRole('heading', { name: 'abuse reporting' })).toBeVisible();
  await expect(page.getByText('DRAFT / LEGAL REVIEW REQUIRED')).toBeVisible();
  await expect(page.getByText(/operators cannot read net messages/i)).toBeVisible();
  await expect(page.getByText(/nothing is sent automatically/i)).toBeVisible();
  await expect(page.getByText(/ABUSE_EMAIL must be replaced/i)).toBeVisible();
  await context.close();
});

test('landing establishes a net and joins from a pasted link', async ({ browser }) => {
  const context = await isolatedContext(browser);
  const host = await context.newPage();
  await host.goto('/');
  await expect(host.getByRole('heading', { name: 'MIDS' })).toBeVisible();
  await expect(host.getByText('PUBLIC NET // CODE ONLY // E2E')).toBeVisible();

  const joinInput = host.getByLabel('JOIN NET / PASTE LINK');
  await expect(joinInput).toHaveAttribute('type', 'text');
  await expect(joinInput).toHaveAttribute('autocomplete', 'off');
  await expect(joinInput).toHaveAttribute('data-lpignore', 'true');
  await expect(joinInput).toHaveAttribute('data-1p-ignore', 'true');

  await host.getByRole('button', { name: 'ESTABLISH NET' }).click();
  await expect(host.getByRole('status')).toHaveText('AWAITING STATION 2');
  expect(await host.evaluate(() => window.location.hash)).toBe('');
  const shareLink = await host.getByLabel('Net link').inputValue();
  expect(shareLink).toMatch(/\/r#[A-Za-z0-9_-]{43}$/);

  const guest = await context.newPage();
  await guest.goto('/');
  await guest.getByLabel('JOIN NET / PASTE LINK').fill('not a net link');
  await guest.getByLabel('JOIN NET / PASTE LINK').press('Enter');
  await expect(guest.getByText('LINK INVALID')).toBeVisible();
  await guest.getByLabel('JOIN NET / PASTE LINK').fill(shareLink);
  await guest.getByLabel('JOIN NET / PASTE LINK').press('Enter');
  await expect(host.getByRole('status')).toHaveText('ENC OK');
  await expect(guest.getByRole('status')).toHaveText('ENC OK');
  await expect(host.getByLabel('Net link')).toBeHidden();

  await context.close();
});
