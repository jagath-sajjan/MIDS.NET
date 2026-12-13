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

async function readyPair(browser: Browser) {
  const context = await isolatedContext(browser);
  const first = await context.newPage();
  const second = await context.newPage();
  await Promise.all([first.goto(netUrl), second.goto(netUrl)]);
  await expect(first.getByRole('status')).toHaveText('ENC OK');
  await expect(second.getByRole('status')).toHaveText('ENC OK');
  return { context, first, second };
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
  await first.getByRole('button', { name: 'TRANSMIT', exact: true }).click();
  const firstMessage = second.locator('.room-entry--message').last();
  await expect(firstMessage).toContainText('... --- ...');
  await expect(firstMessage).not.toContainText('SOS');

  await second.getByLabel(/enter a message to send as morse/i).fill('OK');
  await second.getByRole('button', { name: 'TRANSMIT', exact: true }).click();
  const secondMessage = first.locator('.room-entry--message').last();
  await expect(secondMessage).toContainText('--- -.-');
  await expect(secondMessage).not.toContainText('OK');

  await first.getByRole('button', { name: 'LIGHT' }).click();
  await expect(second.getByRole('button', { name: 'LIGHT' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await first.getByLabel(/enter a message to send as morse/i).fill('HELLO VIA LIGHT');
  await first.getByRole('button', { name: 'TRANSMIT', exact: true }).click();
  const lightMessage = second.locator('.room-entry--message').last();
  await expect(lightMessage).toContainText('MORSE');
  await expect(lightMessage).toContainText(
    '.... . .-.. .-.. --- / ...- .. .- / .-.. .. --. .... -',
  );
  await expect(lightMessage).not.toContainText('HELLO VIA LIGHT');
  await expect(lightMessage.locator('canvas.room-light-animation')).toBeVisible();
  await expect(lightMessage.getByRole('button', { name: 'STOP' })).toBeVisible();
  await expect(
    first.getByText('Flashing can trigger seizures. I opt in to animated clips.'),
  ).toHaveCount(0);
  await expect(first.getByText('Reduced intensity')).toHaveCount(0);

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
  await first.getByRole('button', { name: 'TRANSMIT TAP' }).click();
  const tapMessage = second.locator('.room-entry--message').last();
  await expect(tapMessage).toContainText('MORSE');
  await expect(tapMessage.locator('.room-payload')).toHaveText('...');

  await first.getByRole('button', { name: 'TYPE', exact: true }).click();
  await first.getByRole('button', { name: 'VOICE' }).click();
  await expect(second.getByRole('button', { name: 'VOICE' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(second.locator('.console-status-strip')).toContainText('OUTPUT VOICE');
  await first.getByLabel(/enter a message to send as morse/i).fill('VOICE CHECK');
  await first.getByRole('button', { name: 'TRANSMIT', exact: true }).click();
  const voiceMessage = second.locator('.room-entry--message').last();
  await expect(voiceMessage).toContainText('MORSE');
  await expect(voiceMessage).toContainText('...- --- .. -.-. . / -.-. .... . -.-. -.-');
  await expect(voiceMessage).not.toContainText('VOICE CHECK');

  await first.getByRole('button', { name: 'TEXT', exact: true }).click();
  await expect(second.getByRole('button', { name: 'TEXT', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );

  await first.getByRole('button', { name: 'CAESAR' }).click();
  await expect(second.getByRole('button', { name: 'CAESAR' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  const shiftKey = first.getByLabel('SHIFT', { exact: true });
  await shiftKey.fill('5');
  const peerShiftKey = second.getByLabel('SHIFT', { exact: true });
  await peerShiftKey.fill('5');
  await first.getByLabel(/enter a message to send as caesar/i).fill('ABC');
  await first.getByRole('button', { name: 'TRANSMIT', exact: true }).click();
  const caesarMessage = second.locator('.room-entry--message').last();
  await expect(caesarMessage).toContainText('FGH');
  await expect(caesarMessage).not.toContainText('ABC');

  await first.waitForTimeout(1100);
  await first.getByRole('button', { name: 'NATO' }).click();
  await expect(second.getByRole('button', { name: 'NATO' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await first.getByLabel(/enter a message to send as nato/i).fill('AB');
  await first.getByRole('button', { name: 'TRANSMIT', exact: true }).click();
  const natoMessage = second.locator('.room-entry--message').last();
  await expect(natoMessage).toContainText('ALFA BRAVO');
  await expect(natoMessage).not.toContainText('AB');

  await first.waitForTimeout(1100);
  await first.getByRole('button', { name: 'BIN' }).click();
  await expect(second.getByRole('button', { name: 'BIN' })).toHaveAttribute('aria-pressed', 'true');
  await first.getByLabel(/enter a message to send as bin/i).fill('A');
  await first.getByRole('button', { name: 'TRANSMIT', exact: true }).click();
  const binMessage = second.locator('.room-entry--message').last();
  await expect(binMessage).toContainText('01000001');

  await first.waitForTimeout(1100);
  await first.getByRole('button', { name: 'HEX' }).click();
  await expect(second.getByRole('button', { name: 'HEX' })).toHaveAttribute('aria-pressed', 'true');
  await first.getByLabel(/enter a message to send as hex/i).fill('HI');
  await first.getByRole('button', { name: 'TRANSMIT', exact: true }).click();
  const hexMessage = second.locator('.room-entry--message').last();
  await expect(hexMessage).toContainText('48 49');

  await first.waitForTimeout(1100);
  await first.getByRole('button', { name: 'ATBASH' }).click();
  await expect(second.getByRole('button', { name: 'ATBASH' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await first.getByLabel(/enter a message to send as atbash/i).fill('AZ');
  await first.getByRole('button', { name: 'TRANSMIT', exact: true }).click();
  const atbashMessage = second.locator('.room-entry--message').last();
  await expect(atbashMessage).toContainText('ZA');

  await first.waitForTimeout(1100);
  await first.getByRole('button', { name: 'VIGENERE' }).click();
  await expect(second.getByRole('button', { name: 'VIGENERE' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  const keyWord = first.getByLabel('KEY', { exact: true });
  await keyWord.fill('LEMON');
  const peerKeyWord = second.getByLabel('KEY', { exact: true });
  await peerKeyWord.fill('LEMON');
  await first.getByLabel(/enter a message to send as vigenere/i).fill('ATTACKATDAWN');
  await first.getByRole('button', { name: 'TRANSMIT', exact: true }).click();
  const vigenereMessage = second.locator('.room-entry--message').last();
  await expect(vigenereMessage).toContainText('LXFOPVEFRNHR');
  await expect(vigenereMessage).not.toContainText('ATTACKATDAWN');

  await first.getByLabel(/enter a message to send as vigenere/i).fill('/report');
  await first.getByRole('button', { name: 'TRANSMIT', exact: true }).click();
  const reportDialog = first.getByRole('dialog', { name: 'ABUSE REPORT' });
  await expect(reportDialog).toBeVisible();
  await expect(reportDialog.getByRole('textbox', { name: 'Report preview' })).toHaveValue(
    /TRANSCRIPT: OMITTED/,
  );
  await expect(reportDialog.getByRole('link', { name: 'OPEN EMAIL' })).toHaveAttribute(
    'href',
    /^mailto:ABUSE_EMAIL/,
  );
  await reportDialog.getByLabel('Include the last 20 coded payloads (off by default)').check();
  await expect(reportDialog.getByRole('textbox', { name: 'Report preview' })).toHaveValue(
    /LXFOPVEFRNHR/,
  );
  await expect(reportDialog.getByRole('textbox', { name: 'Report preview' })).not.toHaveValue(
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

test('blocks clipboard and screen capture shortcuts but allows the join link', async ({
  browser,
}) => {
  const context = await isolatedContext(browser);
  const page = await context.newPage();
  await page.goto(netUrl);
  await expect(page.getByRole('status')).toHaveText('AWAITING STATION 2');
  await expect(page.locator('html')).toHaveAttribute('data-privacy-shield', 'active');

  const blocked = await page.evaluate(() => {
    const copyData = new DataTransfer();
    copyData.setData('text/plain', 'SENSITIVE');
    const copy = new ClipboardEvent('copy', {
      bubbles: true,
      cancelable: true,
      clipboardData: copyData,
    });
    document.body.dispatchEvent(copy);

    const paste = new ClipboardEvent('paste', {
      bubbles: true,
      cancelable: true,
      clipboardData: new DataTransfer(),
    });
    document.body.dispatchEvent(paste);

    const menu = new MouseEvent('contextmenu', { bubbles: true, cancelable: true });
    document.body.dispatchEvent(menu);

    const shortcut = new KeyboardEvent('keydown', {
      bubbles: true,
      cancelable: true,
      key: 'c',
      metaKey: true,
    });
    document.body.dispatchEvent(shortcut);

    return {
      copy: copy.defaultPrevented,
      copiedText: copyData.getData('text/plain'),
      paste: paste.defaultPrevented,
      menu: menu.defaultPrevented,
      shortcut: shortcut.defaultPrevented,
    };
  });

  expect(blocked).toEqual({
    copy: true,
    copiedText: '',
    paste: true,
    menu: true,
    shortcut: true,
  });

  const capture = await page.evaluate(() => {
    const event = new KeyboardEvent('keydown', {
      bubbles: true,
      cancelable: true,
      key: 'PrintScreen',
      code: 'PrintScreen',
    });
    document.body.dispatchEvent(event);
    return {
      prevented: event.defaultPrevented,
      shield: document.documentElement.dataset.captureShield ?? '',
    };
  });
  expect(capture).toEqual({ prevented: true, shield: 'active' });
  await expect(page.locator('html')).toHaveAttribute('data-capture-shield', 'active');

  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('data-privacy-shield', 'active');
  const join = page.getByLabel('JOIN NET / PASTE LINK');
  const joinPaste = await join.evaluate((input) => {
    const data = new DataTransfer();
    data.setData('text/plain', 'AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8');
    const event = new ClipboardEvent('paste', {
      bubbles: true,
      cancelable: true,
      clipboardData: data,
    });
    input.dispatchEvent(event);
    return event.defaultPrevented;
  });
  expect(joinPaste).toBe(false);
  await expect(page.getByText('LINK READY / PRESS ENTER')).toBeVisible();

  await context.close();
});

test('tap input is limited to morse and binary and sends binary bits', async ({ browser }) => {
  const { context, first, second } = await readyPair(browser);

  await first.getByRole('button', { name: 'NATO', exact: true }).click();
  await expect(first.getByRole('button', { name: 'TAP', exact: true })).toHaveCount(0);

  await first.getByRole('button', { name: 'BIN', exact: true }).click();
  const tapMode = first.getByRole('button', { name: 'TAP', exact: true });
  await tapMode.click();
  await expect(tapMode).toHaveAttribute('aria-pressed', 'true');
  await expect(first.getByRole('button', { name: 'BYTE GAP', exact: true })).toBeVisible();
  await expect(first.getByRole('button', { name: 'WORD GAP', exact: true })).toHaveCount(0);

  const tapKey = first.getByRole('button', { name: 'Tap key (tap for 0 or hold for 1)' });
  async function enterBit(bit: '0' | '1'): Promise<void> {
    await tapKey.dispatchEvent('pointerdown', { pointerId: 1, pointerType: 'mouse' });
    await first.waitForTimeout(bit === '1' ? 450 : 80);
    await tapKey.dispatchEvent('pointerup', { pointerId: 1, pointerType: 'mouse' });
  }

  for (const bit of ['0', '1', '0', '0', '0', '0', '0', '1'] as const) {
    await enterBit(bit);
  }

  const transmit = first.getByRole('button', { name: 'TRANSMIT TAP', exact: true });
  await expect(transmit).toBeEnabled();
  await transmit.click();

  const message = second.locator('.room-entry--message').last();
  await expect(message).toContainText('BIN');
  await expect(message.locator('.room-payload')).toHaveText('01000001');
  await message.getByRole('button', { name: 'DECIPHER', exact: true }).click();
  await expect(message.locator('.room-decipher-text')).toHaveText('A');

  await first.getByRole('button', { name: 'NATO', exact: true }).click();
  await expect(first.getByRole('button', { name: 'TAP', exact: true })).toHaveCount(0);
  await expect(first.getByRole('button', { name: 'TYPE', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );

  await context.close();
});

test('light and voice outputs are limited by the selected code', async ({ browser }) => {
  const { context, first, second } = await readyPair(browser);

  await expect(first.getByRole('button', { name: 'LIGHT', exact: true })).toBeVisible();
  await first.getByRole('button', { name: 'LIGHT', exact: true }).click();
  await expect(
    first.getByText('Flashing can trigger seizures. I opt in to animated clips.'),
  ).toHaveCount(0);
  await expect(first.getByText('Reduced intensity')).toHaveCount(0);
  await first.getByRole('button', { name: 'TEXT', exact: true }).click();

  await first.getByRole('button', { name: 'NATO', exact: true }).click();
  await expect(first.getByRole('button', { name: 'LIGHT', exact: true })).toHaveCount(0);
  await expect(first.getByRole('button', { name: 'VOICE', exact: true })).toBeVisible();

  await first.getByRole('button', { name: 'VOICE', exact: true }).click();
  await expect(second.getByRole('button', { name: 'VOICE', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(first.locator('.voice-readout')).toContainText('NATO / STATIC');
  await expect(first.getByRole('button', { name: 'UNLOCK AUDIO' })).toHaveCount(0);
  await first.getByLabel(/enter a message to send as nato/i).fill('AB');
  await first.getByRole('button', { name: 'TRANSMIT', exact: true }).click();
  const voiceMessage = second.locator('.room-entry--message').last();
  await expect(voiceMessage).toContainText('ALFA BRAVO');
  await expect(voiceMessage.locator('.room-voice-message')).toContainText(
    'MILITARY VOICE / STATIC',
  );
  await expect(voiceMessage.getByRole('button', { name: 'REPLAY' })).toBeEnabled();

  await first.getByRole('button', { name: 'BIN', exact: true }).click();
  await expect(first.getByRole('button', { name: 'LIGHT', exact: true })).toHaveCount(0);
  await expect(first.getByRole('button', { name: 'VOICE', exact: true })).toHaveCount(0);
  await expect(first.getByRole('button', { name: 'TEXT', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );

  await first.getByRole('button', { name: 'MORSE', exact: true }).click();
  await expect(first.getByRole('button', { name: 'LIGHT', exact: true })).toBeVisible();
  await expect(first.getByRole('button', { name: 'VOICE', exact: true })).toBeVisible();

  await context.close();
});

test('deciphers Morse Caesar and Vigenere traffic locally', async ({ browser }) => {
  const { context, first, second } = await readyPair(browser);

  await first.getByLabel(/enter a message to send as morse/i).fill('SOS');
  await first.getByRole('button', { name: 'TRANSMIT', exact: true }).click();
  const morseMessage = second.locator('.room-entry--message').last();
  await expect(morseMessage.locator('.room-payload')).toHaveText('... --- ...');
  await expect(morseMessage).not.toContainText('SOS');
  const morseDecipher = morseMessage.getByRole('button', { name: 'DECIPHER', exact: true });
  await expect(morseDecipher).toHaveAttribute('aria-expanded', 'false');

  await morseDecipher.click();
  await expect(morseMessage).toContainText('DECIPHERED / LOCAL ONLY');
  await expect(morseMessage.locator('.room-decipher-text')).toHaveText('SOS');
  const morseHide = morseMessage.getByRole('button', { name: 'HIDE', exact: true });
  await expect(morseHide).toHaveAttribute('aria-expanded', 'true');

  await second.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      get: () => 'hidden',
    });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect(morseMessage.locator('.room-decipher-text')).toHaveCount(0);
  await second.evaluate(() => {
    delete (document as unknown as Record<string, unknown>).visibilityState;
  });

  await morseMessage.getByRole('button', { name: 'DECIPHER', exact: true }).click();
  await expect(morseMessage.locator('.room-decipher-text')).toHaveText('SOS');
  await morseMessage.getByRole('button', { name: 'HIDE', exact: true }).click();
  await expect(morseMessage.locator('.room-decipher-text')).toHaveCount(0);

  await first.waitForTimeout(1100);
  await first.getByRole('button', { name: 'CAESAR' }).click();
  await expect(second.getByRole('button', { name: 'CAESAR' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(first.locator('#room-code-key')).toHaveAttribute('placeholder', '1 to 25');
  await first.getByLabel('SHIFT', { exact: true }).fill('5');
  await first.getByLabel(/enter a message to send as caesar/i).fill('ABC');
  await first.getByRole('button', { name: 'TRANSMIT', exact: true }).click();
  const caesarMessage = second.locator('.room-entry--message').last();
  await expect(caesarMessage.locator('.room-payload')).toHaveText('FGH');
  await expect(caesarMessage).not.toContainText('ABC');

  await caesarMessage.getByRole('button', { name: 'DECIPHER', exact: true }).click();
  const caesarPrompt = caesarMessage.locator('.room-decipher-prompt');
  await expect(caesarPrompt).toBeVisible();
  await expect(caesarPrompt.getByLabel('SHIFT', { exact: true })).toBeFocused();
  await expect(caesarPrompt.getByLabel('SHIFT', { exact: true })).toHaveAttribute(
    'placeholder',
    '1 to 25',
  );
  await caesarPrompt.getByLabel('SHIFT', { exact: true }).press('Escape');
  await expect(caesarPrompt).toHaveCount(0);
  await expect(caesarMessage.getByRole('button', { name: 'DECIPHER', exact: true })).toBeFocused();

  await caesarMessage.getByRole('button', { name: 'DECIPHER', exact: true }).click();
  await caesarPrompt.getByLabel('SHIFT', { exact: true }).fill('5');
  await caesarPrompt.getByLabel('SHIFT', { exact: true }).press('Enter');
  await expect(caesarMessage.locator('.room-decipher-text')).toHaveText('ABC');
  await expect(caesarMessage).toContainText('NO CHECK ON THIS CODE. WRONG KEY GIVES NOISE.');

  await first.waitForTimeout(1100);
  await first.getByRole('button', { name: 'VIGENERE' }).click();
  await expect(second.getByRole('button', { name: 'VIGENERE' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(first.locator('#room-code-key')).toHaveAttribute('placeholder', 'letters');
  await first.getByLabel('KEY', { exact: true }).fill('LEMON');
  await first.getByLabel(/enter a message to send as vigenere/i).fill('ATTACKATDAWN');
  await first.getByRole('button', { name: 'TRANSMIT', exact: true }).click();
  const vigenereMessage = second.locator('.room-entry--message').last();
  await expect(vigenereMessage.locator('.room-payload')).toHaveText('LXFOPVEFRNHR');
  await expect(vigenereMessage).not.toContainText('ATTACKATDAWN');

  await vigenereMessage.getByRole('button', { name: 'DECIPHER', exact: true }).click();
  const vigenerePrompt = vigenereMessage.locator('.room-decipher-prompt');
  await expect(vigenerePrompt.getByLabel('KEY', { exact: true })).toBeFocused();
  await expect(vigenerePrompt.getByLabel('KEY', { exact: true })).toHaveAttribute(
    'placeholder',
    'letters',
  );
  await vigenerePrompt.getByLabel('KEY', { exact: true }).fill('LEMON');
  await vigenerePrompt.getByRole('button', { name: 'APPLY', exact: true }).click();
  await expect(vigenereMessage.locator('.room-decipher-text')).toHaveText('ATTACKATDAWN');
  await expect(vigenereMessage).toContainText('DECIPHERED / LOCAL ONLY');
  await expect(vigenereMessage).toContainText('NO CHECK ON THIS CODE. WRONG KEY GIVES NOISE.');

  await context.close();
});

test('sends morse nato binary hex and atbash payloads as is', async ({ browser }) => {
  const { context, first, second } = await readyPair(browser);

  async function sendCoded(
    label: string,
    asIs: boolean,
    payload: string,
    expectedPayload: string,
    decoded: string,
  ): Promise<void> {
    await first.waitForTimeout(1100);
    await first.getByRole('button', { name: label, exact: true }).click();
    const toggle = first.getByRole('button', { name: 'AS IS', exact: true });
    if (asIs) {
      await expect(toggle).toHaveAttribute('aria-pressed', 'false');
      await toggle.click();
      await expect(toggle).toHaveAttribute('aria-pressed', 'true');
    } else {
      await expect(toggle).toHaveCount(0);
    }
    const inputLabel = asIs
      ? new RegExp(`enter a coded ${label.toLowerCase()} payload to send as is`, 'i')
      : new RegExp(`enter a message to send as ${label.toLowerCase()}`, 'i');
    await first.getByLabel(inputLabel).fill(payload);
    await first.getByRole('button', { name: 'TRANSMIT', exact: true }).click();

    const message = second.locator('.room-entry--message').last();
    await expect(message.locator('.room-payload')).toHaveText(expectedPayload);
    await message.getByRole('button', { name: 'DECIPHER', exact: true }).click();
    await expect(message.locator('.room-decipher-text')).toHaveText(decoded);
  }

  await sendCoded('MORSE', false, '... --- ...', '... --- ...', 'SOS');
  await sendCoded('NATO', false, 'sierra oscar sierra', 'SIERRA OSCAR SIERRA', 'SOS');
  await sendCoded('BIN', false, '01010011 01001111 01010011', '01010011 01001111 01010011', 'SOS');
  await sendCoded('HEX', false, '53 4F 53', '53 4F 53', 'SOS');
  await sendCoded('ATBASH', true, 'SVOOL', 'SVOOL', 'HELLO');

  await context.close();
});

test('sends caesar and vigenere payloads as is without a sender key', async ({ browser }) => {
  const { context, first, second } = await readyPair(browser);

  await first.getByRole('button', { name: 'CAESAR', exact: true }).click();
  await expect(second.getByRole('button', { name: 'CAESAR', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  const toggle = first.getByRole('button', { name: 'AS IS', exact: true });
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await expect(first.getByLabel('SHIFT', { exact: true })).toHaveValue('');
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await first.getByLabel(/enter a coded caesar payload to send as is/i).fill('FGH');
  await expect(first.getByRole('button', { name: 'TRANSMIT', exact: true })).toBeEnabled();
  await first.getByRole('button', { name: 'TRANSMIT', exact: true }).click();

  const caesarMessage = second.locator('.room-entry--message').last();
  await expect(caesarMessage.locator('.room-payload')).toHaveText('FGH');
  await caesarMessage.getByRole('button', { name: 'DECIPHER', exact: true }).click();
  const caesarPrompt = caesarMessage.locator('.room-decipher-prompt');
  await caesarPrompt.getByLabel('SHIFT', { exact: true }).fill('5');
  await caesarPrompt.getByLabel('SHIFT', { exact: true }).press('Enter');
  await expect(caesarMessage.locator('.room-decipher-text')).toHaveText('ABC');

  await first.waitForTimeout(1100);
  await first.getByRole('button', { name: 'VIGENERE', exact: true }).click();
  await expect(second.getByRole('button', { name: 'VIGENERE', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await expect(first.getByLabel('KEY', { exact: true })).toHaveValue('');
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await first.getByLabel(/enter a coded vigenere payload to send as is/i).fill('LXFOPVEFRNHR');
  await expect(first.getByRole('button', { name: 'TRANSMIT', exact: true })).toBeEnabled();
  await first.getByRole('button', { name: 'TRANSMIT', exact: true }).click();

  const vigenereMessage = second.locator('.room-entry--message').last();
  await expect(vigenereMessage.locator('.room-payload')).toHaveText('LXFOPVEFRNHR');
  await vigenereMessage.getByRole('button', { name: 'DECIPHER', exact: true }).click();
  const vigenerePrompt = vigenereMessage.locator('.room-decipher-prompt');
  await vigenerePrompt.getByLabel('KEY', { exact: true }).fill('LEMON');
  await vigenerePrompt.getByRole('button', { name: 'APPLY', exact: true }).click();
  await expect(vigenereMessage.locator('.room-decipher-text')).toHaveText('ATTACKATDAWN');

  await context.close();
});

test('hardcore hides decipher while helper opens the cheat sheet', async ({ browser }) => {
  const { context, first, second } = await readyPair(browser);

  await first.getByLabel(/enter a message to send as morse/i).fill('SOS');
  await first.getByRole('button', { name: 'TRANSMIT', exact: true }).click();
  const message = second.locator('.room-entry--message').last();
  await expect(message.getByRole('button', { name: 'DECIPHER', exact: true })).toBeVisible();

  await second.getByRole('button', { name: 'HARDCORE' }).click();
  await expect(second.getByRole('button', { name: 'HARDCORE' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(
    second.locator('.room-entry--message').getByRole('button', { name: 'DECIPHER', exact: true }),
  ).toHaveCount(0);
  await expect(second.getByRole('heading', { name: 'field cheat sheet' })).toHaveCount(0);

  await second.getByRole('button', { name: 'HELPER' }).click();
  await expect(second.getByRole('heading', { name: 'field cheat sheet' })).toBeVisible();
  await expect(
    second.locator('.room-entry--message').getByRole('button', { name: 'DECIPHER', exact: true }),
  ).toBeVisible();
  await second.getByRole('button', { name: 'CLOSE', exact: true }).click();
  await expect(second.getByRole('heading', { name: 'field cheat sheet' })).toHaveCount(0);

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
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const host = await context.newPage();
  await host.goto('/');
  await expect(host.getByRole('heading', { name: 'MIDS' })).toBeVisible();
  await expect(host.getByText('E2E')).toBeVisible();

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
  await host.getByRole('button', { name: 'COPY LINK' }).click();
  await expect(host.getByRole('button', { name: 'COPIED' })).toBeVisible();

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

test('secret never leaks in request urls websocket frames or console output', async ({
  browser,
}) => {
  const context = await isolatedContext(browser);
  const page = await context.newPage();
  const leaked: string[] = [];

  page.on('request', (request) => {
    if (request.url().includes(netSecret)) {
      leaked.push(`request:${request.url()}`);
    }
  });
  page.on('websocket', (socket) => {
    if (socket.url().includes(netSecret)) {
      leaked.push(`ws:${socket.url()}`);
    }
    socket.on('framesent', (frame) => {
      if (String(frame.payload).includes(netSecret)) {
        leaked.push('ws-frame-sent');
      }
    });
    socket.on('framereceived', (frame) => {
      if (String(frame.payload).includes(netSecret)) {
        leaked.push('ws-frame-received');
      }
    });
  });
  page.on('console', (message) => {
    if (message.text().includes(netSecret)) {
      leaked.push(`console:${message.text()}`);
    }
  });

  await page.goto(netUrl);
  expect(await page.evaluate(() => window.location.hash)).toBe('');
  await expect(page.getByRole('status')).toHaveText('AWAITING STATION 2');
  expect(leaked).toEqual([]);
  await context.close();
});

test('station reconnects after peer drop and reconfirms encryption', async ({ browser }) => {
  const context = await isolatedContext(browser);
  const first = await context.newPage();
  const second = await context.newPage();
  await Promise.all([first.goto(netUrl), second.goto(netUrl)]);
  await expect(first.getByRole('status')).toHaveText('ENC OK');
  await expect(second.getByRole('status')).toHaveText('ENC OK');

  await second.getByLabel(/enter a message to send as morse/i).fill('/out');
  await second.getByRole('button', { name: 'TRANSMIT', exact: true }).click();
  await expect(
    first.locator('.room-entry--warning').filter({ hasText: 'STATION OFFLINE' }),
  ).toBeVisible();
  await second.close();

  const rejoined = await context.newPage();
  await rejoined.goto(netUrl);
  await expect(first.getByRole('status')).toHaveText('ENC OK');
  await expect(rejoined.getByRole('status')).toHaveText('ENC OK');

  await rejoined.getByLabel(/enter a message to send as morse/i).fill('BACK ONLINE');
  await rejoined.getByRole('button', { name: 'TRANSMIT', exact: true }).click();
  await expect(
    first
      .locator('.room-entry--message')
      .filter({ hasText: '-... .- -.-. -.- / --- -. .-.. .. -. .' })
      .last(),
  ).toBeVisible();
  await context.close();
});

test('net closes automatically when the idle limit is reached', async ({ browser }) => {
  const context = await isolatedContext(browser);
  const page = await context.newPage();
  await page.clock.install();
  await page.goto(netUrl);
  await expect(page.getByRole('status')).toHaveText('AWAITING STATION 2');

  await page.clock.fastForward(15 * 60 * 1000 + 2000);
  await expect(page.getByText('IDLE LIMIT REACHED')).toBeVisible();
  await expect(page.getByLabel(/enter a message/i)).toHaveCount(0);
  await context.close();
});

test('routes fit mobile tablet and desktop viewports without horizontal scroll', async ({
  browser,
}) => {
  const context = await isolatedContext(browser);
  const page = await context.newPage();
  for (const viewport of [
    { width: 390, height: 844 },
    { width: 1024, height: 768 },
    { width: 1440, height: 900 },
  ]) {
    await page.setViewportSize(viewport);
    for (const route of ['/', netUrl, '/terms']) {
      await page.goto(route);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth,
      );
      expect(
        overflow,
        `horizontal overflow on ${route} at ${String(viewport.width)}x${String(viewport.height)}`,
      ).toBe(false);
    }
  }
  await context.close();
});
