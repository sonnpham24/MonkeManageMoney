import type { PeriodPreset, RecurringFrequency } from './types';

export const MIN_VALID_YEAR = 1900;
export const MAX_VALID_YEAR = 2100;

export function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function getDaysInMonth(year: number, month: number): number {
  if (!Number.isInteger(year) || !Number.isInteger(month) || month < 1 || month > 12) {
    return 0;
  }
  return new Date(year, month, 0).getDate();
}

export function isValidCalendarDate(year: number, month: number, day: number): boolean {
  if (
    !Number.isInteger(year) ||
    !Number.isInteger(month) ||
    !Number.isInteger(day) ||
    year < MIN_VALID_YEAR ||
    year > MAX_VALID_YEAR ||
    month < 1 ||
    month > 12 ||
    day < 1
  ) {
    return false;
  }
  return day <= getDaysInMonth(year, month);
}

export function isValidIsoDate(isoDate: string): boolean {
  const m = isoDate.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return false;
  return isValidCalendarDate(Number(m[1]), Number(m[2]), Number(m[3]));
}

export function isValidTimeStr(timeStr: string): boolean {
  const m = timeStr.trim().match(/^(\d{2}):(\d{2})$/);
  if (!m) return false;
  const hh = Number(m[1]);
  const mm = Number(m[2]);
  return hh >= 0 && hh <= 23 && mm >= 0 && mm <= 59;
}

export function isValidIsoDateTime(isoDateTime: string): boolean {
  const m = isoDateTime.trim().match(/^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})$/);
  if (!m) return false;
  return isValidIsoDate(m[1]) && isValidTimeStr(m[2]);
}

export function isValidMonthStr(monthStr: string): boolean {
  const m = monthStr.trim().match(/^(\d{4})-(\d{2})$/);
  if (!m) return false;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  return y >= MIN_VALID_YEAR && y <= MAX_VALID_YEAR && mo >= 1 && mo <= 12;
}

/**
 * Strictly parses a user-facing `dd/mm/yyyy` date string into canonical `YYYY-MM-DD`.
 * Rejects `mm/dd/yyyy`, impossible calendar days (e.g. 31/02/2026), and out-of-range years.
 */
export function parseDmyToIso(input: string): string | null {
  const m = input.trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!m) return null;
  const day = Number(m[1]);
  const month = Number(m[2]);
  const year = Number(m[3]);
  if (!isValidCalendarDate(year, month, day)) return null;
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

/**
 * Parses `dd/mm/yyyy` or `dd/mm/yyyy HH:mm` (or `dd/mm/yyyyTHH:mm`) strictly into `YYYY-MM-DDTHH:mm`.
 */
export function parseDmyDateTimeToIso(input: string): string | null {
  const m = input.trim().match(/^(\d{1,2}\/\d{1,2}\/\d{4})(?:[T\s](\d{1,2}):(\d{1,2})(?::\d{1,2})?)?$/);
  if (!m) return null;
  const isoDate = parseDmyToIso(m[1]);
  if (!isoDate) return null;

  const hh = Number(m[2] ?? '9');
  const mm = Number(m[3] ?? '0');
  if (!Number.isInteger(hh) || !Number.isInteger(mm) || hh < 0 || hh > 23 || mm < 0 || mm > 59) {
    return null;
  }
  return `${isoDate}T${pad2(hh)}:${pad2(mm)}`;
}

/**
 * Shared CSV/Excel date parser: prioritizes strict `dd/mm/yyyy [HH:mm]` and unambiguous ISO `yyyy-mm-dd [HH:mm]`.
 * Rejects `mm/dd/yyyy` and impossible calendar/time values.
 */
export function normalizeImportDateTime(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const dmy = parseDmyDateTimeToIso(trimmed);
  if (dmy) return dmy;

  const isoMatch = trimmed.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T\s](\d{1,2}):(\d{1,2})(?::\d{1,2})?)?$/);
  if (isoMatch) {
    const year = Number(isoMatch[1]);
    const month = Number(isoMatch[2]);
    const day = Number(isoMatch[3]);
    if (!isValidCalendarDate(year, month, day)) return null;
    const hh = Number(isoMatch[4] ?? '9');
    const mm = Number(isoMatch[5] ?? '0');
    if (!Number.isInteger(hh) || !Number.isInteger(mm) || hh < 0 || hh > 23 || mm < 0 || mm > 59) {
      return null;
    }
    return `${year}-${pad2(month)}-${pad2(day)}T${pad2(hh)}:${pad2(mm)}`;
  }

  return null;
}

/**
 * Formats canonical `YYYY-MM-DD` (or `YYYY-MM-DDTHH:mm`) into `dd/mm/yyyy`.
 */
export function formatIsoToDmy(isoDateOrDateTime: string): string {
  const m = isoDateOrDateTime.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return isoDateOrDateTime;
  return `${m[3]}/${m[2]}/${m[1]}`;
}

/**
 * Formats canonical `YYYY-MM-DDTHH:mm` (or ISO UTC timestamp) into `dd/mm/yyyy HH:mm`.
 */
export function formatIsoDateTimeToDmy(isoDateTime: string): string {
  const trimmed = isoDateTime.trim();
  const localMatch = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})[T\s](\d{2}):(\d{2})/);
  if (localMatch && !trimmed.endsWith('Z')) {
    return `${localMatch[3]}/${localMatch[2]}/${localMatch[1]} ${localMatch[4]}:${localMatch[5]}`;
  }
  const dt = new Date(trimmed);
  if (Number.isNaN(dt.getTime())) return trimmed;
  return `${pad2(dt.getDate())}/${pad2(dt.getMonth() + 1)}/${dt.getFullYear()} ${pad2(dt.getHours())}:${pad2(dt.getMinutes())}`;
}

/**
 * Formats canonical `YYYY-MM-DD` into `dd/mm`.
 */
export function formatIsoToDm(isoDate: string): string {
  const m = isoDate.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return isoDate;
  return `${m[3]}/${m[2]}`;
}

/**
 * Formats canonical `YYYY-MM` into `mm/yyyy`.
 */
export function formatMonthToMy(monthStr: string): string {
  const m = monthStr.trim().match(/^(\d{4})-(\d{2})$/);
  if (!m) return monthStr;
  return `${m[2]}/${m[1]}`;
}

/**
 * Parses `mm/yyyy` strictly into canonical `YYYY-MM`.
 */
export function parseMyToMonth(input: string): string | null {
  const m = input.trim().match(/^(\d{1,2})\/(\d{4})$/);
  if (!m) return null;
  const month = Number(m[1]);
  const year = Number(m[2]);
  if (year < MIN_VALID_YEAR || year > MAX_VALID_YEAR || month < 1 || month > 12) return null;
  return `${year}-${pad2(month)}`;
}

export function validateDateRange(
  fromIso: string,
  toIso: string,
): 'ok' | 'invalid_from' | 'invalid_to' | 'inverted' {
  if (!isValidIsoDate(fromIso)) return 'invalid_from';
  if (!isValidIsoDate(toIso)) return 'invalid_to';
  if (fromIso > toIso) return 'inverted';
  return 'ok';
}

export function toLocalDateStr(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

export function toLocalDateTimeStr(date: Date): string {
  return `${toLocalDateStr(date)}T${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
}

export function toMonthStr(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}`;
}

export function getPeriodBounds(
  preset: PeriodPreset,
  referenceDate: Date = new Date(),
  customFrom?: string,
  customTo?: string,
): { dateFrom: string; dateTo: string } {
  const todayStr = toLocalDateStr(referenceDate);

  if (preset === 'custom' && customFrom && customTo) {
    const rangeCheck = validateDateRange(customFrom, customTo);
    if (rangeCheck === 'invalid_from' || rangeCheck === 'invalid_to') {
      throw new Error('Invalid custom date format');
    }
    if (rangeCheck === 'inverted') {
      throw new Error('Start date cannot be after end date');
    }
    return {
      dateFrom: `${customFrom}T00:00`,
      dateTo: `${customTo}T23:59`,
    };
  }

  if (preset === 'day') {
    return { dateFrom: `${todayStr}T00:00`, dateTo: `${todayStr}T23:59` };
  }

  if (preset === 'week' || preset === 'lastWeek') {
    const dayOfWeek = referenceDate.getDay(); // 0=Sun..6=Sat
    const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
    const monday = new Date(referenceDate);
    monday.setDate(referenceDate.getDate() + diffToMonday + (preset === 'lastWeek' ? -7 : 0));
    const sunday = new Date(monday);
    sunday.setDate(monday.getDate() + 6);
    return {
      dateFrom: `${toLocalDateStr(monday)}T00:00`,
      dateTo: `${toLocalDateStr(sunday)}T23:59`,
    };
  }

  if (preset === 'lastMonth') {
    const firstOfPrev = new Date(referenceDate.getFullYear(), referenceDate.getMonth() - 1, 1);
    const y = firstOfPrev.getFullYear();
    const m = firstOfPrev.getMonth() + 1;
    const lastDay = getDaysInMonth(y, m);
    return {
      dateFrom: `${y}-${pad2(m)}-01T00:00`,
      dateTo: `${y}-${pad2(m)}-${pad2(lastDay)}T23:59`,
    };
  }

  if (preset === 'year') {
    const y = referenceDate.getFullYear();
    return { dateFrom: `${y}-01-01T00:00`, dateTo: `${y}-12-31T23:59` };
  }

  // default: 'month'
  const y = referenceDate.getFullYear();
  const m = referenceDate.getMonth() + 1;
  const lastDay = getDaysInMonth(y, m);
  return {
    dateFrom: `${y}-${pad2(m)}-01T00:00`,
    dateTo: `${y}-${pad2(m)}-${pad2(lastDay)}T23:59`,
  };
}

/**
 * Resolves which calendar month (`YYYY-MM`) overall monthly budget to compare against.
 */
export function getBudgetTargetMonth(
  preset: PeriodPreset,
  dateFrom: string,
  dateTo: string,
  referenceDate: Date = new Date(),
): string {
  if (preset === 'year') {
    return toMonthStr(referenceDate);
  }
  return dateTo.slice(0, 7) || dateFrom.slice(0, 7) || toMonthStr(referenceDate);
}

/**
 * Computes the immediately preceding comparable date window `[dateFrom, dateTo]`.
 */
export function getPreviousPeriodBounds(
  preset: PeriodPreset,
  dateFrom: string,
  dateTo: string,
): { dateFrom: string; dateTo: string } {
  const fromDateStr = dateFrom.slice(0, 10);
  const toDateStr = dateTo.slice(0, 10);
  const [fy, fm, fd] = fromDateStr.split('-').map(Number);
  const [ty, tm, td] = toDateStr.split('-').map(Number);
  const fromDt = new Date(fy, fm - 1, fd);
  const toDt = new Date(ty, tm - 1, td);

  if (preset === 'month' || preset === 'lastMonth') {
    const prevFirst = new Date(fy, fm - 2, 1);
    const py = prevFirst.getFullYear();
    const pm = prevFirst.getMonth() + 1;
    return {
      dateFrom: `${py}-${pad2(pm)}-01T00:00`,
      dateTo: `${py}-${pad2(pm)}-${pad2(getDaysInMonth(py, pm))}T23:59`,
    };
  }

  if (preset === 'year') {
    const py = fy - 1;
    return { dateFrom: `${py}-01-01T00:00`, dateTo: `${py}-12-31T23:59` };
  }

  const spanDays = Math.max(1, Math.round((toDt.getTime() - fromDt.getTime()) / 86400000) + 1);
  const prevEnd = new Date(fromDt);
  prevEnd.setDate(prevEnd.getDate() - 1);
  const prevStart = new Date(prevEnd);
  prevStart.setDate(prevStart.getDate() - (spanDays - 1));
  return {
    dateFrom: `${toLocalDateStr(prevStart)}T00:00`,
    dateTo: `${toLocalDateStr(prevEnd)}T23:59`,
  };
}

export function advanceDueDate(dateStr: string, frequency: RecurringFrequency): string {
  if (!isValidIsoDate(dateStr)) {
    throw new Error('Invalid due date');
  }
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);

  if (frequency === 'daily') {
    dt.setDate(dt.getDate() + 1);
  } else if (frequency === 'weekly') {
    dt.setDate(dt.getDate() + 7);
  } else if (frequency === 'monthly') {
    const targetMonth = dt.getMonth() + 1;
    const targetYear = dt.getFullYear() + Math.floor(targetMonth / 12);
    const normalizedMonth = targetMonth % 12;
    const maxDayInTargetMonth = new Date(targetYear, normalizedMonth + 1, 0).getDate();
    return `${targetYear}-${pad2(normalizedMonth + 1)}-${pad2(Math.min(d, maxDayInTargetMonth))}`;
  } else if (frequency === 'yearly') {
    const targetYear = y + 1;
    const maxDayInTargetMonth = new Date(targetYear, m, 0).getDate();
    return `${targetYear}-${pad2(m)}-${pad2(Math.min(d, maxDayInTargetMonth))}`;
  }

  return toLocalDateStr(dt);
}
