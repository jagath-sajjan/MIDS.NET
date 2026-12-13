/* SPDX-FileCopyrightText: 2026 MIDS contributors */
/* SPDX-License-Identifier: GPL-3.0-only */

const pasteAllowSelector = '[data-allow-paste="true"]';
const captureShieldDuration = 1_200;
const noticeDuration = 1_800;
const curtainEnabled = import.meta.env.MODE !== 'e2e';

const clipboardNotices = {
  copy: 'COPY BLOCKED',
  cut: 'CUT BLOCKED',
  paste: 'PASTE BLOCKED',
} as const;

type ClipboardAction = keyof typeof clipboardNotices;

function isPasteAllowed(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest(pasteAllowSelector) !== null;
}

function isCaptureShortcut(event: KeyboardEvent): boolean {
  if (event.key === 'PrintScreen' || event.code === 'PrintScreen') {
    return true;
  }
  if (!event.metaKey || !event.shiftKey) {
    return false;
  }
  return (
    event.code === 'Digit3' ||
    event.code === 'Digit4' ||
    event.code === 'Digit5' ||
    event.code === 'KeyS'
  );
}

function isPrintShortcut(event: KeyboardEvent): boolean {
  return (event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'p';
}

function clipboardActionFor(event: KeyboardEvent): ClipboardAction | undefined {
  const modifier = event.metaKey || event.ctrlKey;
  const key = event.key.toLowerCase();
  if (modifier && key === 'c') {
    return 'copy';
  }
  if (modifier && key === 'x') {
    return 'cut';
  }
  if (modifier && key === 'v') {
    return 'paste';
  }
  if (event.ctrlKey && event.key === 'Insert') {
    return 'copy';
  }
  if (event.shiftKey && event.key === 'Insert') {
    return 'paste';
  }
  if (event.shiftKey && event.key === 'Delete') {
    return 'cut';
  }
  return undefined;
}

/**
 * best effort local capture controls; browsers cannot guarantee that an
 * operating system, browser extension, or external camera cannot capture the
 * screen, but clipboard writes, common capture shortcuts, and printing are
 * intercepted so ordinary copy and screen capture paths do not expose traffic.
 */
export function installPrivacyShield(): () => void {
  if (typeof document === 'undefined' || typeof window === 'undefined') {
    return () => undefined;
  }

  const root = document.documentElement;
  const timers = new Set<number>();
  let toast: HTMLDivElement | null = null;
  let noticeTimer: number | undefined;
  let captureTimer: number | undefined;

  function later(callback: () => void, delay: number): void {
    const timer = window.setTimeout(() => {
      timers.delete(timer);
      callback();
    }, delay);
    timers.add(timer);
  }

  function showNotice(message: string): void {
    if (toast === null) {
      toast = document.createElement('div');
      toast.className = 'privacy-toast';
      toast.setAttribute('role', 'status');
      toast.setAttribute('aria-live', 'polite');
      document.body.append(toast);
    }
    toast.textContent = message;
    toast.dataset.visible = 'true';
    if (noticeTimer !== undefined) {
      window.clearTimeout(noticeTimer);
    }
    noticeTimer = window.setTimeout(() => {
      noticeTimer = undefined;
      if (toast !== null) {
        toast.dataset.visible = 'false';
      }
    }, noticeDuration);
  }

  function clearClipboard(): void {
    if (typeof navigator === 'undefined' || !('clipboard' in navigator)) {
      return;
    }
    try {
      void navigator.clipboard.writeText('').catch(() => undefined);
    } catch {
      // clipboard access can be denied; the interception still blocks the write.
    }
  }

  function clearClipboardSoon(): void {
    clearClipboard();
    later(clearClipboard, 120);
    later(clearClipboard, 420);
    later(clearClipboard, 900);
  }

  function activateCaptureShield(): void {
    root.dataset.captureShield = 'active';
    if (captureTimer !== undefined) {
      window.clearTimeout(captureTimer);
    }
    captureTimer = window.setTimeout(() => {
      captureTimer = undefined;
      delete root.dataset.captureShield;
    }, captureShieldDuration);
  }

  function showCurtain(): void {
    if (curtainEnabled) {
      root.dataset.privacyCurtain = 'active';
    }
  }

  function hideCurtain(): void {
    delete root.dataset.privacyCurtain;
  }

  function onWindowBlur(): void {
    showCurtain();
  }

  function onWindowFocus(): void {
    if (document.visibilityState === 'visible') {
      hideCurtain();
    }
  }

  function onVisibilityChange(): void {
    if (document.visibilityState === 'hidden' || !document.hasFocus()) {
      showCurtain();
    } else {
      hideCurtain();
    }
  }

  function blockClipboard(event: ClipboardEvent, action: ClipboardAction): void {
    if (action === 'paste' && isPasteAllowed(event.target)) {
      return;
    }
    event.preventDefault();
    event.stopImmediatePropagation();
    if (action !== 'paste' && event.clipboardData !== null) {
      try {
        event.clipboardData.setData('text/plain', '');
        event.clipboardData.setData('text/html', '');
      } catch {
        // prevented default already stops the browser from writing the selection.
      }
    }
    showNotice(clipboardNotices[action]);
  }

  function onCopy(event: ClipboardEvent): void {
    blockClipboard(event, 'copy');
  }

  function onCut(event: ClipboardEvent): void {
    blockClipboard(event, 'cut');
  }

  function onPaste(event: ClipboardEvent): void {
    blockClipboard(event, 'paste');
  }

  function onContextMenu(event: MouseEvent): void {
    if (isPasteAllowed(event.target)) {
      return;
    }
    event.preventDefault();
    event.stopImmediatePropagation();
    showNotice('CONTEXT MENU BLOCKED');
  }

  function onDragStart(event: DragEvent): void {
    event.preventDefault();
    event.stopImmediatePropagation();
    showNotice('DRAG BLOCKED');
  }

  function onDrop(event: DragEvent): void {
    if (isPasteAllowed(event.target)) {
      return;
    }
    event.preventDefault();
    event.stopImmediatePropagation();
    showNotice('DROP BLOCKED');
  }

  function onKeyDown(event: KeyboardEvent): void {
    if (isCaptureShortcut(event)) {
      event.preventDefault();
      event.stopImmediatePropagation();
      activateCaptureShield();
      clearClipboardSoon();
      showNotice('SCREEN CAPTURE BLOCKED');
      return;
    }

    if (isPrintShortcut(event)) {
      event.preventDefault();
      event.stopImmediatePropagation();
      showNotice('PRINT BLOCKED');
      return;
    }

    const action = clipboardActionFor(event);
    if (action === undefined) {
      return;
    }
    if (action === 'paste' && isPasteAllowed(event.target)) {
      return;
    }
    event.preventDefault();
    event.stopImmediatePropagation();
    showNotice(clipboardNotices[action]);
  }

  function onBeforePrint(): void {
    showNotice('PRINT BLOCKED');
  }

  root.dataset.privacyShield = 'active';
  document.addEventListener('copy', onCopy, true);
  document.addEventListener('cut', onCut, true);
  document.addEventListener('paste', onPaste, true);
  document.addEventListener('contextmenu', onContextMenu, true);
  document.addEventListener('dragstart', onDragStart, true);
  document.addEventListener('drop', onDrop, true);
  document.addEventListener('keydown', onKeyDown, true);
  document.addEventListener('visibilitychange', onVisibilityChange);
  window.addEventListener('blur', onWindowBlur);
  window.addEventListener('focus', onWindowFocus);
  window.addEventListener('beforeprint', onBeforePrint);
  if (document.visibilityState === 'hidden') {
    showCurtain();
  }

  return () => {
    document.removeEventListener('copy', onCopy, true);
    document.removeEventListener('cut', onCut, true);
    document.removeEventListener('paste', onPaste, true);
    document.removeEventListener('contextmenu', onContextMenu, true);
    document.removeEventListener('dragstart', onDragStart, true);
    document.removeEventListener('drop', onDrop, true);
    document.removeEventListener('keydown', onKeyDown, true);
    document.removeEventListener('visibilitychange', onVisibilityChange);
    window.removeEventListener('blur', onWindowBlur);
    window.removeEventListener('focus', onWindowFocus);
    window.removeEventListener('beforeprint', onBeforePrint);
    for (const timer of timers) {
      window.clearTimeout(timer);
    }
    timers.clear();
    if (noticeTimer !== undefined) {
      window.clearTimeout(noticeTimer);
    }
    if (captureTimer !== undefined) {
      window.clearTimeout(captureTimer);
    }
    delete root.dataset.privacyShield;
    delete root.dataset.captureShield;
    toast?.remove();
    toast = null;
  };
}
