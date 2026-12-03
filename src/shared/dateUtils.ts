import type { PeriodPreset, RecurringFrequency } from './types';

export function pad2(n: number): string {
  return String(n).padStart(2, '0');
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
    return {
      dateFrom: `${customFrom}T00:00`,
      dateTo: `${customTo}T23:59`,
    };
  }

  if (preset === 'day') {
    return { dateFrom: `${todayStr}T00:00`, dateTo: `${todayStr}T23:59` };
  }

  if (preset === 'week') {
    const dayOfWeek = referenceDate.getDay(); // 0=Sun..6=Sat
    const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
    const monday = new Date(referenceDate);
    monday.setDate(referenceDate.getDate() + diffToMonday);
    const sunday = new Date(monday);
    sunday.setDate(monday.getDate() + 6);
    return {
      dateFrom: `${toLocalDateStr(monday)}T00:00`,
      dateTo: `${toLocalDateStr(sunday)}T23:59`,
    };
  }

  if (preset === 'year') {
    const y = referenceDate.getFullYear();
    return { dateFrom: `${y}-01-01T00:00`, dateTo: `${y}-12-31T23:59` };
  }

  // default: 'month'
  const y = referenceDate.getFullYear();
  const m = referenceDate.getMonth() + 1;
  const lastDay = new Date(y, m, 0).getDate();
  return {
    dateFrom: `${y}-${pad2(m)}-01T00:00`,
    dateTo: `${y}-${pad2(m)}-${pad2(lastDay)}T23:59`,
  };
}

export function advanceDueDate(dateStr: string, frequency: RecurringFrequency): string {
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

