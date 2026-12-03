import { describe, expect, it } from 'vitest';
import {
  evaluateMoneyExpression,
  formatMoneyExpressionInput,
  formatNumberWithDots,
  normalizeFormattedExpression,
} from '../../src/shared/expressionParser';
import {
  formatMoney,
  roundMoney,
  suggestTransferDestinationAmount,
  toPrimaryCurrency,
} from '../../src/shared/currency';
import { advanceDueDate, getPeriodBounds } from '../../src/shared/dateUtils';

describe('evaluateMoneyExpression', () => {
  it('evaluates basic arithmetic expressions with precedence and parentheses', () => {
    expect(evaluateMoneyExpression('50000+15000')).toEqual({ ok: true, value: 65000 });
    expect(evaluateMoneyExpression('100000 - 25000 * 2')).toEqual({ ok: true, value: 50000 });
    expect(evaluateMoneyExpression('(50 + 25) * 2')).toEqual({ ok: true, value: 150 });
    expect(evaluateMoneyExpression('100 / 4 + 12.5')).toEqual({ ok: true, value: 37.5 });
  });

  it('rejects invalid expressions, division by zero, and code strings', () => {
    expect(evaluateMoneyExpression('')).toEqual({ ok: false, error: 'EMPTY' });
    expect(evaluateMoneyExpression('100 / 0')).toEqual({ ok: false, error: 'DIV_ZERO' });
    expect(evaluateMoneyExpression('50++2')).toEqual({ ok: false, error: 'INVALID_TOKEN' });
    expect(evaluateMoneyExpression('process.exit(1)')).toEqual({ ok: false, error: 'INVALID_SYNTAX' });
  });

  it('formats live inputs with thousand dots and normalizes back for math evaluation', () => {
    expect(formatNumberWithDots(100000)).toBe('100.000');
    expect(formatNumberWithDots(10000000000)).toBe('10.000.000.000');
    expect(formatMoneyExpressionInput('100000')).toBe('100.000');
    expect(formatMoneyExpressionInput('50000+15000')).toBe('50.000+15.000');
    expect(formatMoneyExpressionInput('1234,5', true)).toBe('1.234,5');
    expect(normalizeFormattedExpression('50.000+15.000', false)).toBe('50000+15000');
    expect(normalizeFormattedExpression('1.234,5', true)).toBe('1234.5');
  });
});

describe('currency utilities', () => {
  it('rounds VND to 0 decimals and USD to 2 decimals', () => {
    expect(roundMoney(12345.67, 'VND')).toBe(12346);
    expect(roundMoney(12.345, 'USD')).toBe(12.35);
  });

  it('converts to primary currency and suggests cross-currency transfer amounts', () => {
    expect(toPrimaryCurrency(100, 25000, 'VND')).toBe(2500000);
    expect(suggestTransferDestinationAmount(2500000, 1, 25000, 'USD')).toBe(100);
    expect(suggestTransferDestinationAmount(10, 25000, 1, 'VND')).toBe(250000);
  });

  it('formats VND and USD cleanly', () => {
    expect(formatMoney(150000, 'VND', 'vi')).toContain('₫');
    expect(formatMoney(42.5, 'USD', 'en')).toContain('$');
  });
});

describe('date utilities', () => {
  it('calculates day, week, month, year, and custom period bounds', () => {
    const ref = new Date(2026, 11, 3, 10, 0); // 2026-12-03 (Thursday)
    expect(getPeriodBounds('day', ref)).toEqual({
      dateFrom: '2026-12-03T00:00',
      dateTo: '2026-12-03T23:59',
    });
    expect(getPeriodBounds('week', ref)).toEqual({
      dateFrom: '2026-11-30T00:00',
      dateTo: '2026-12-06T23:59',
    });
    expect(getPeriodBounds('month', ref)).toEqual({
      dateFrom: '2026-12-01T00:00',
      dateTo: '2026-12-31T23:59',
    });
    expect(getPeriodBounds('year', ref)).toEqual({
      dateFrom: '2026-01-01T00:00',
      dateTo: '2026-12-31T23:59',
    });
    expect(getPeriodBounds('custom', ref, '2026-10-01', '2026-10-15')).toEqual({
      dateFrom: '2026-10-01T00:00',
      dateTo: '2026-10-15T23:59',
    });
  });

  it('advances recurring due dates safely across month-ends and leap years', () => {
    expect(advanceDueDate('2026-12-03', 'daily')).toBe('2026-12-04');
    expect(advanceDueDate('2026-12-03', 'weekly')).toBe('2026-12-10');
    expect(advanceDueDate('2026-01-31', 'monthly')).toBe('2026-02-28');
    expect(advanceDueDate('2024-02-29', 'yearly')).toBe('2025-02-28');
  });
});

