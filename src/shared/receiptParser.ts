import { isValidCalendarDate, pad2, toLocalDateTimeStr } from './dateUtils';
import type { TransactionType } from './types';

export interface ParsedBankReceipt {
  type: Exclude<TransactionType, 'transfer'>;
  amount: number;
  occurredAt: string;
  note: string;
  referenceCode: string;
  fingerprint: string;
  bankHint: string;
  rawText: string;
}

function stripDiacritics(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase();
}

function parseFormattedAmountToken(rawToken: string): number {
  const cleaned = rawToken.trim().replace(/\s+/g, '');
  if (!cleaned) return 0;

  // Handle standard VN / Techcombank grouping like "150,000" or "1.500.000"
  if (/^\d{1,3}([.,]\d{3})+$/.test(cleaned)) {
    const val = Number(cleaned.replace(/[.,]/g, ''));
    return Number.isFinite(val) ? val : 0;
  }

  // Handle "150,000.00" or "150.000,00"
  if (/^\d{1,3}(,\d{3})+\.\d{1,2}$/.test(cleaned)) {
    const val = Math.round(Number(cleaned.replace(/,/g, '')));
    return Number.isFinite(val) ? val : 0;
  }
  if (/^\d{1,3}(\.\d{3})+,\d{1,2}$/.test(cleaned)) {
    const val = Math.round(Number(cleaned.replace(/\./g, '').replace(',', '.')));
    return Number.isFinite(val) ? val : 0;
  }

  // Plain integer string e.g. "50000"
  if (/^\d{4,12}$/.test(cleaned)) {
    const val = Number(cleaned);
    return Number.isFinite(val) ? val : 0;
  }

  return 0;
}

function extractReferenceCode(rawText: string): string {
  const ftMatch = rawText.match(/\b(FT\d{8,}[A-Z0-9]*)\b/i);
  if (ftMatch) return ftMatch[1].toUpperCase();

  const labeledMatch = rawText.match(
    /(?:m[aã]\s*giao\s*d[iị]ch|s[oố]\s*tham\s*chi[eế]u|m[aã]\s*tham\s*chi[eế]u|m[aã]\s*chu[yể]n\s*ti[eề]n|reference(?:\s*no)?|transaction\s*id|ref)[:\s#]*([A-Z0-9-]{6,32})/i,
  );
  if (labeledMatch) return labeledMatch[1].trim().toUpperCase();

  return '';
}

function extractAmountAndSign(rawText: string, referenceCode: string): { amount: number; explicitSign: '+' | '-' | null } {
  let sanitized = rawText;
  if (referenceCode) {
    sanitized = sanitized.replaceAll(referenceCode, ' ');
  }
  // Remove typical bank account numbers (standalone 9..19 digit continuous numbers without separators)
  sanitized = sanitized.replace(/\b\d{9,19}\b/g, ' ');

  // 1. Look for explicit currency-tagged tokens: VND 150,000 / 150,000 VND / 150.000 đ / +200,000₫
  const currencyPatterns = [
    /([+-])?\s*(?:VND|VNĐ|VNÐ|VNO|₫|đ)\s*(\d{1,3}(?:[.,]\d{3})+(?:[.,]\d{1,2})?|\d{4,12})\b/gi,
    /([+-])?\s*(\d{1,3}(?:[.,]\d{3})+(?:[.,]\d{1,2})?|\d{4,12})\s*(?:VND|VNĐ|VNÐ|VNO|₫|đ)(?![a-zA-Z])/gi,
  ];

  for (const re of currencyPatterns) {
    for (const match of sanitized.matchAll(re)) {
      const signChar = match[1] === '+' || match[1] === '-' ? match[1] : null;
      const val = parseFormattedAmountToken(match[2] ?? '');
      if (val >= 100 && val <= 100_000_000_000) {
        return { amount: val, explicitSign: signChar };
      }
    }
  }

  // 2. Look on amount-labeled lines
  const lines = sanitized.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const folded = stripDiacritics(lines[i]);
    if (/(so tien|chuyen|thanh toan|amount|tong tien)/.test(folded)) {
      const candidateLine = `${lines[i]} ${lines[i + 1] ?? ''}`;
      const m = candidateLine.match(/([+-])?\s*(\d{1,3}(?:[.,]\d{3})+|\d{4,12})/);
      if (m) {
        const val = parseFormattedAmountToken(m[2]);
        if (val >= 100 && val <= 100_000_000_000) {
          return {
            amount: val,
            explicitSign: m[1] === '+' || m[1] === '-' ? m[1] : null,
          };
        }
      }
    }
  }

  // 3. Fallback: first grouped money token anywhere in receipt
  const grouped = sanitized.match(/([+-])?\s*(\d{1,3}(?:[.,]\d{3})+)\b/);
  if (grouped) {
    const val = parseFormattedAmountToken(grouped[2]);
    if (val >= 1000 && val <= 100_000_000_000) {
      return {
        amount: val,
        explicitSign: grouped[1] === '+' || grouped[1] === '-' ? grouped[1] : null,
      };
    }
  }

  return { amount: 0, explicitSign: null };
}

function extractOccurredAt(rawText: string, now: Date): string {
  const defaultDateTime = toLocalDateTimeStr(now);
  const defaultTime = defaultDateTime.slice(11, 16);

  // Pattern A: HH:mm(:ss)? nearby dd/mm/yyyy or dd-mm-yyyy
  const timeFirst = rawText.match(
    /(\d{1,2}):(\d{2})(?::\d{2})?[^\d\n]{1,12}(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})/,
  );
  if (timeFirst) {
    const hh = Number(timeFirst[1]);
    const mm = Number(timeFirst[2]);
    const day = Number(timeFirst[3]);
    const month = Number(timeFirst[4]);
    const year = Number(timeFirst[5]);
    if (hh <= 23 && mm <= 59 && isValidCalendarDate(year, month, day)) {
      return `${year}-${pad2(month)}-${pad2(day)}T${pad2(hh)}:${pad2(mm)}`;
    }
  }

  // Pattern B: dd/mm/yyyy or dd-mm-yyyy followed by HH:mm(:ss)?
  const dateFirst = rawText.match(
    /(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})[^\d\n]{0,16}(\d{1,2}):(\d{2})(?::\d{2})?/,
  );
  if (dateFirst) {
    const day = Number(dateFirst[1]);
    const month = Number(dateFirst[2]);
    const year = Number(dateFirst[3]);
    const hh = Number(dateFirst[4]);
    const mm = Number(dateFirst[5]);
    if (hh <= 23 && mm <= 59 && isValidCalendarDate(year, month, day)) {
      return `${year}-${pad2(month)}-${pad2(day)}T${pad2(hh)}:${pad2(mm)}`;
    }
  }

  // Pattern C: Techcombank Vietnamese month text: "08 thg 12, 2026" / "8 tháng 12 2026 lúc 14:30"
  const folded = stripDiacritics(rawText);
  const vnMonthMatch = folded.match(
    /(\d{1,2})\s*(?:thg|thang)\s*(\d{1,2})[,\s]+(\d{4})(?:[^\d\n]{0,12}(\d{1,2}):(\d{2}))?/,
  );
  if (vnMonthMatch) {
    const day = Number(vnMonthMatch[1]);
    const month = Number(vnMonthMatch[2]);
    const year = Number(vnMonthMatch[3]);
    const hh = vnMonthMatch[4] != null ? Number(vnMonthMatch[4]) : Number(defaultTime.slice(0, 2));
    const mm = vnMonthMatch[5] != null ? Number(vnMonthMatch[5]) : Number(defaultTime.slice(3, 5));
    if (hh <= 23 && mm <= 59 && isValidCalendarDate(year, month, day)) {
      return `${year}-${pad2(month)}-${pad2(day)}T${pad2(hh)}:${pad2(mm)}`;
    }
  }

  // Pattern D: Date only dd/mm/yyyy
  const dateOnly = rawText.match(/\b(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})\b/);
  if (dateOnly) {
    const day = Number(dateOnly[1]);
    const month = Number(dateOnly[2]);
    const year = Number(dateOnly[3]);
    if (isValidCalendarDate(year, month, day)) {
      return `${year}-${pad2(month)}-${pad2(day)}T${defaultTime}`;
    }
  }

  return defaultDateTime;
}

function detectBankHint(foldedText: string): string {
  if (foldedText.includes('techcombank') || /\btcb\b/.test(foldedText)) return 'Techcombank';
  if (foldedText.includes('vietcombank') || /\bvcb\b/.test(foldedText)) return 'Vietcombank';
  if (foldedText.includes('mbbank') || /\bmb bank\b/.test(foldedText)) return 'MBBank';
  if (foldedText.includes('tpbank')) return 'TPBank';
  if (foldedText.includes('vietinbank')) return 'VietinBank';
  if (foldedText.includes('bidv')) return 'BIDV';
  if (foldedText.includes('vpbank')) return 'VPBank';
  if (/\bacb\b/.test(foldedText)) return 'ACB';
  return 'Bank';
}

function extractLabeledField(lines: string[], labelPatterns: RegExp[]): string {
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    const folded = stripDiacritics(line);
    for (const pattern of labelPatterns) {
      const m = folded.match(pattern);
      if (m) {
        const colonIdx = line.indexOf(':');
        if (colonIdx >= 0) {
          const inlineVal = line.slice(colonIdx + 1).trim();
          if (inlineVal) return inlineVal;
        } else {
          const sameLineRest = line.slice(m[0].length).trim().replace(/^[-:]\s*/, '');
          if (sameLineRest && sameLineRest.length >= 2) return sameLineRest;
        }
        // Check next line if value wraps below label (very common on Techcombank receipts!)
        const nextLine = (lines[i + 1] ?? '').trim();
        if (
          nextLine &&
          !/^(thoi gian|ma giao dich|so tham chieu|ngay|nguon|tu tai khoan|ben nhan|toi)/i.test(
            stripDiacritics(nextLine),
          )
        ) {
          return nextLine;
        }
      }
    }
  }
  return '';
}

function extractNote(rawText: string, bankHint: string): string {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const message = extractLabeledField(lines, [
    /^(?:loi nhan|noi dung|dien giai|mo ta|ghi chu|content|description|remark)\b/i,
  ]);

  const recipient = extractLabeledField(lines, [
    /^(?:chuyen toi|chuyen den|toi|den|nguoi nhan|nguoi thu huong|don vi thu huong|beneficiary|to)\b/i,
  ]);

  if (recipient && message) {
    const fRec = stripDiacritics(recipient);
    const fMsg = stripDiacritics(message);
    if (fMsg.includes(fRec)) return message.slice(0, 120);
    return `${recipient} - ${message}`.slice(0, 120);
  }
  if (message) return message.slice(0, 120);
  if (recipient) return recipient.slice(0, 120);

  return `${bankHint} transfer`;
}

export function buildReceiptFingerprint(
  type: Exclude<TransactionType, 'transfer'>,
  amount: number,
  occurredAt: string,
  referenceCode: string,
  note: string,
): string {
  if (referenceCode.trim()) {
    return `ref:${referenceCode.trim().toUpperCase()}`;
  }
  const normalizedNote = stripDiacritics(note).replace(/\s+/g, ' ').trim().slice(0, 64);
  return `tx:${type}:${amount}:${occurredAt.slice(0, 16)}:${normalizedNote}`;
}

export function parseBankReceiptText(rawText: string, now: Date = new Date()): ParsedBankReceipt {
  const normalizedRaw = rawText.trim();
  const folded = stripDiacritics(normalizedRaw);
  const bankHint = detectBankHint(folded);
  const referenceCode = extractReferenceCode(normalizedRaw);
  const { amount, explicitSign } = extractAmountAndSign(normalizedRaw, referenceCode);
  const occurredAt = extractOccurredAt(normalizedRaw, now);

  let type: Exclude<TransactionType, 'transfer'> = 'expense';
  if (
    explicitSign === '+' ||
    /\b(nhan tien|tien vao|ghi co|da nhan|ban nhan duoc|chuyen den tai khoan cua ban|hoan tien)\b/.test(
      folded,
    )
  ) {
    type = 'income';
  }

  const note = extractNote(normalizedRaw, bankHint);
  const fingerprint = buildReceiptFingerprint(type, amount, occurredAt, referenceCode, note);

  return {
    type,
    amount,
    occurredAt,
    note,
    referenceCode,
    fingerprint,
    bankHint,
    rawText: normalizedRaw,
  };
}

