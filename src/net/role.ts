const hostFlag = 'mids.host';

export function setHostIntent(): void {
  try {
    window.sessionStorage.setItem(hostFlag, '1');
  } catch {
    // a blocked session store only removes the host panel
  }
}

export function readHostIntent(): boolean {
  try {
    return window.sessionStorage.getItem(hostFlag) === '1';
  } catch {
    return false;
  }
}

export function clearHostIntent(): void {
  try {
    window.sessionStorage.removeItem(hostFlag);
  } catch {
    // ignore a blocked session store
  }
}
