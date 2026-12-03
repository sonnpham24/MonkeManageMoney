import type { Language } from './types';

export interface CurrencyMeta {
  code: string;
  symbol: string;
  decimals: number;
  labelVi: string;
  labelEn: string;
}

export const SUPPORTED_CURRENCIES: CurrencyMeta[] = [
  { code: 'VND', symbol: '₫', decimals: 0, labelVi: 'VNĐ (Việt Nam Đồng)', labelEn: 'VND (Vietnamese Dong)' },
  { code: 'USD', symbol: '$', decimals: 2, labelVi: 'USD (Đô la Mỹ)', labelEn: 'USD (US Dollar)' },
  { code: 'EUR', symbol: '€', decimals: 2, labelVi: 'EUR (Euro)', labelEn: 'EUR (Euro)' },
  { code: 'JPY', symbol: '¥', decimals: 0, labelVi: 'JPY (Yên Nhật)', labelEn: 'JPY (Japanese Yen)' },
  { code: 'GBP', symbol: '£', decimals: 2, labelVi: 'GBP (Bảng Anh)', labelEn: 'GBP (British Pound)' },
  { code: 'KRW', symbol: '₩', decimals: 0, labelVi: 'KRW (Won Hàn Quốc)', labelEn: 'KRW (South Korean Won)' },
  { code: 'SGD', symbol: 'S$', decimals: 2, labelVi: 'SGD (Đô la Singapore)', labelEn: 'SGD (Singapore Dollar)' },
  { code: 'THB', symbol: '฿', decimals: 2, labelVi: 'THB (Baht Thái)', labelEn: 'THB (Thai Baht)' },
  { code: 'AUD', symbol: 'A$', decimals: 2, labelVi: 'AUD (Đô la Úc)', labelEn: 'AUD (Australian Dollar)' },
];

const ZERO_DECIMAL_CODES = new Set(['VND', 'JPY', 'KRW']);

export function getCurrencyDecimals(currency: string): number {
  const upper = currency.toUpperCase();
  if (ZERO_DECIMAL_CODES.has(upper)) return 0;
  return 2;
}

export function roundMoney(amount: number, currency: string): number {
  const decimals = getCurrencyDecimals(currency);
  const factor = Math.pow(10, decimals);
  return Math.round((amount + Number.EPSILON) * factor) / factor;
}

export function toPrimaryCurrency(
  amount: number,
  walletExchangeRate: number,
  primaryCurrency: string,
): number {
  return roundMoney(amount * walletExchangeRate, primaryCurrency);
}

export function suggestTransferDestinationAmount(
  sourceAmount: number,
  sourceExchangeRate: number,
  destinationExchangeRate: number,
  destinationCurrency: string,
): number {
  if (destinationExchangeRate <= 0) return 0;
  const primaryEquivalent = sourceAmount * sourceExchangeRate;
  return roundMoney(primaryEquivalent / destinationExchangeRate, destinationCurrency);
}

export function formatMoney(
  amount: number,
  currency: string,
  language: Language = 'vi',
): string {
  const code = currency.toUpperCase();
  const decimals = getCurrencyDecimals(code);
  const locale = language === 'vi' ? 'vi-VN' : 'en-US';
  const rounded = roundMoney(amount, code);

  if (code === 'VND') {
    const formattedNumber = new Intl.NumberFormat(locale, {
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(rounded);
    return `${formattedNumber} ₫`;
  }

  try {
    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency: code,
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    }).format(rounded);
  } catch {
    const formattedNumber = new Intl.NumberFormat(locale, {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    }).format(rounded);
    return `${formattedNumber} ${code}`;
  }
}

