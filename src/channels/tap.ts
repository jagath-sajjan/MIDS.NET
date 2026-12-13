/* SPDX-FileCopyrightText: 2026 MIDS contributors */
/* SPDX-License-Identifier: GPL-3.0-only */
export type TapSymbol = '.' | '-' | '0' | '1';
export type TapSymbolHandler = (symbol: TapSymbol) => void;

export class TapKeyController {
  private startedAt: number | undefined;
  private unitMs: number;
  private shortSymbol: TapSymbol;
  private longSymbol: TapSymbol;
  private readonly onSymbol: TapSymbolHandler;

  constructor(
    onSymbol: TapSymbolHandler,
    unitMs = 180,
    shortSymbol: TapSymbol = '.',
    longSymbol: TapSymbol = '-',
  ) {
    this.onSymbol = onSymbol;
    this.unitMs = this.validateUnit(unitMs);
    this.shortSymbol = shortSymbol;
    this.longSymbol = longSymbol;
  }

  get isPressed(): boolean {
    return this.startedAt !== undefined;
  }

  setUnit(unitMs: number): void {
    this.unitMs = this.validateUnit(unitMs);
  }

  setSymbols(shortSymbol: TapSymbol, longSymbol: TapSymbol): void {
    this.shortSymbol = shortSymbol;
    this.longSymbol = longSymbol;
  }

  press(at = performance.now()): void {
    if (this.startedAt === undefined) {
      this.startedAt = at;
    }
  }

  release(at = performance.now()): TapSymbol | undefined {
    if (this.startedAt === undefined) {
      return undefined;
    }
    const duration = Math.max(0, at - this.startedAt);
    this.startedAt = undefined;
    const symbol: TapSymbol = duration < this.unitMs * 2 ? this.shortSymbol : this.longSymbol;
    this.onSymbol(symbol);
    return symbol;
  }

  cancel(): void {
    this.startedAt = undefined;
  }

  private validateUnit(unitMs: number): number {
    if (!Number.isSafeInteger(unitMs) || unitMs < 1 || unitMs > 10_000) {
      throw new Error('tap unit must be an integer from 1 to 10000 milliseconds');
    }
    return unitMs;
  }
}
