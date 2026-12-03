import React, { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { formatMonthToMy, isValidMonthStr, pad2, parseMyToMonth } from '../../shared/dateUtils';

interface MonthInputProps {
  value: string; // YYYY-MM
  onChange: (monthStr: string) => void;
  invalidErrorText?: string;
  ariaLabel?: string;
}

export function MonthInput({
  value,
  onChange,
  invalidErrorText = 'mm/yyyy',
  ariaLabel,
}: MonthInputProps) {
  const [text, setText] = useState(() => formatMonthToMy(value));
  const [error, setError] = useState(false);

  useEffect(() => {
    if (isValidMonthStr(value)) {
      setText(formatMonthToMy(value));
      setError(false);
    }
  }, [value]);

  const stepMonth = (delta: number) => {
    if (!isValidMonthStr(value)) return;
    const [y, m] = value.split('-').map(Number);
    const total = y * 12 + (m - 1) + delta;
    const nextYear = Math.floor(total / 12);
    const nextMonth = (total % 12) + 1;
    if (nextYear < 1900 || nextYear > 2100) return;
    onChange(`${nextYear}-${pad2(nextMonth)}`);
  };

  const handleTextChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const cleaned = e.target.value.replace(/[^\d/]/g, '').slice(0, 7);
    const next =
      cleaned.length > text.length && cleaned.length === 2 && !cleaned.includes('/')
        ? `${cleaned}/`
        : cleaned;
    setText(next);

    if (next.length === 7) {
      const parsed = parseMyToMonth(next);
      if (parsed) {
        setError(false);
        onChange(parsed);
      } else {
        setError(true);
      }
    } else {
      setError(next.length > 0 && next.length >= 2 && Number(next.slice(0, 2)) > 12);
    }
  };

  const handleBlur = () => {
    const parsed = parseMyToMonth(text);
    if (!parsed) {
      setError(true);
      setText(formatMonthToMy(value));
      setTimeout(() => setError(false), 1200);
    } else {
      setError(false);
      onChange(parsed);
    }
  };

  return (
    <div
      className={`inline-flex items-center rounded-xl border bg-white dark:bg-[#1C1815] overflow-hidden ${
        error
          ? 'border-rose-500 ring-2 ring-rose-500/20'
          : 'border-stone-300 dark:border-[#342C26]'
      }`}
    >
      <button
        type="button"
        onClick={() => stepMonth(-1)}
        className="px-2 py-2 text-stone-500 hover:bg-stone-100 dark:hover:bg-[#26201C] cursor-pointer"
        aria-label="Previous month"
      >
        <ChevronLeft className="h-4 w-4" />
      </button>
      <input
        type="text"
        inputMode="numeric"
        maxLength={7}
        value={text}
        onChange={handleTextChange}
        onBlur={handleBlur}
        placeholder="mm/yyyy"
        aria-label={ariaLabel ?? 'mm/yyyy'}
        title={invalidErrorText}
        className="w-20 bg-transparent text-center text-sm font-mono font-semibold tabular-nums text-stone-900 dark:text-stone-100 focus:outline-none py-1.5"
      />
      <button
        type="button"
        onClick={() => stepMonth(1)}
        className="px-2 py-2 text-stone-500 hover:bg-stone-100 dark:hover:bg-[#26201C] cursor-pointer"
        aria-label="Next month"
      >
        <ChevronRight className="h-4 w-4" />
      </button>
    </div>
  );
}

