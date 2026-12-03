import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Calendar, ChevronLeft, ChevronRight } from 'lucide-react';
import {
  formatIsoToDmy,
  getDaysInMonth,
  isValidIsoDate,
  pad2,
  parseDmyToIso,
  toLocalDateStr,
} from '../../shared/dateUtils';

interface DateInputProps {
  value: string; // YYYY-MM-DD
  onChange: (isoDate: string) => void;
  onValidityChange?: (isValid: boolean, error?: string) => void;
  minIso?: string;
  maxIso?: string;
  invalidErrorText?: string;
  rangeErrorText?: string;
  required?: boolean;
  compact?: boolean;
  ariaLabel?: string;
  className?: string;
}

function autoFormatDmyInput(raw: string, prevText: string): string {
  const cleaned = raw.replace(/[^\d/]/g, '');
  // Allow natural deletion when user hits backspace
  if (cleaned.length < prevText.length) {
    return cleaned.slice(0, 10);
  }
  const digits = cleaned.replace(/\D/g, '').slice(0, 8);
  if (digits.length <= 2) {
    return digits.length === 2 && !cleaned.endsWith('/') ? `${digits}/` : digits;
  }
  if (digits.length <= 4) {
    const body = `${digits.slice(0, 2)}/${digits.slice(2)}`;
    return digits.length === 4 && !cleaned.endsWith('/') ? `${body}/` : body;
  }
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
}

function hasInvalidPrefix(text: string): boolean {
  const parts = text.split('/');
  if (parts[0] && parts[0].length === 2) {
    const d = Number(parts[0]);
    if (d < 1 || d > 31) return true;
  }
  if (parts[1] && parts[1].length === 2) {
    const m = Number(parts[1]);
    if (m < 1 || m > 12) return true;
  }
  return false;
}

export function DateInput({
  value,
  onChange,
  onValidityChange,
  minIso,
  maxIso,
  invalidErrorText = 'Ngày không hợp lệ (dd/mm/yyyy)',
  rangeErrorText = 'Khoảng ngày không hợp lệ',
  required = true,
  compact = false,
  ariaLabel,
  className = '',
}: DateInputProps) {
  const [text, setText] = useState<string>(() => (isValidIsoDate(value) ? formatIsoToDmy(value) : ''));
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);

  const initCal = useMemo(() => {
    if (isValidIsoDate(value)) {
      const [y, m] = value.split('-').map(Number);
      return { year: y, month: m };
    }
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() + 1 };
  }, [value]);

  const [viewYear, setViewYear] = useState(initCal.year);
  const [viewMonth, setViewMonth] = useState(initCal.month);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const validateText = (nextText: string, checkIncomplete: boolean): string | null => {
    const trimmed = nextText.trim();
    if (!trimmed) {
      return required ? invalidErrorText : null;
    }
    if (hasInvalidPrefix(trimmed)) {
      return invalidErrorText;
    }
    if (trimmed.length < 10) {
      return checkIncomplete ? invalidErrorText : null;
    }
    const iso = parseDmyToIso(trimmed);
    if (!iso) {
      return invalidErrorText;
    }
    if ((minIso && isValidIsoDate(minIso) && iso < minIso) || (maxIso && isValidIsoDate(maxIso) && iso > maxIso)) {
      return rangeErrorText;
    }
    return null;
  };

  useEffect(() => {
    if (isValidIsoDate(value)) {
      const formatted = formatIsoToDmy(value);
      setText(formatted);
      const [y, m] = value.split('-').map(Number);
      setViewYear(y);
      setViewMonth(m);
    }
  }, [value]);

  useEffect(() => {
    const err = validateText(text, true);
    setError(err);
    onValidityChange?.(!err, err ?? undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, minIso, maxIso]);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [open]);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    const formatted = autoFormatDmyInput(raw, text);
    setText(formatted);

    // Check strict validation immediately
    const err = validateText(formatted, false);
    if (err) {
      setError(err);
      onValidityChange?.(false, err);
      return;
    }

    if (formatted.length === 10) {
      const iso = parseDmyToIso(formatted);
      if (iso) {
        setError(null);
        onValidityChange?.(true);
        onChange(iso);
      } else {
        setError(invalidErrorText);
        onValidityChange?.(false, invalidErrorText);
      }
    } else {
      // Incomplete while actively typing
      setError(null);
      onValidityChange?.(false, invalidErrorText);
    }
  };

  const handleBlur = () => {
    const err = validateText(text, true);
    setError(err);
    onValidityChange?.(!err, err ?? undefined);
  };

  const handleSelectDay = (day: number) => {
    const iso = `${viewYear}-${pad2(viewMonth)}-${pad2(day)}`;
    if ((minIso && iso < minIso) || (maxIso && iso > maxIso)) return;
    const dmy = formatIsoToDmy(iso);
    setText(dmy);
    setError(null);
    onValidityChange?.(true);
    onChange(iso);
    setOpen(false);
  };

  const prevMonth = () => {
    if (viewMonth === 1) {
      setViewYear((y) => y - 1);
      setViewMonth(12);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const nextMonth = () => {
    if (viewMonth === 12) {
      setViewYear((y) => y + 1);
      setViewMonth(1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const daysInViewMonth = getDaysInMonth(viewYear, viewMonth);
  const firstDayJs = new Date(viewYear, viewMonth - 1, 1).getDay(); // 0=Sun..6=Sat
  const leadingEmpty = firstDayJs === 0 ? 6 : firstDayJs - 1; // Monday first
  const todayIso = toLocalDateStr(new Date());

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <div className="relative flex items-center">
        <input
          type="text"
          inputMode="numeric"
          maxLength={10}
          value={text}
          onChange={handleInputChange}
          onBlur={handleBlur}
          placeholder="dd/mm/yyyy"
          aria-label={ariaLabel ?? 'dd/mm/yyyy'}
          aria-invalid={Boolean(error)}
          title={error ?? 'dd/mm/yyyy'}
          className={`w-full rounded-lg border pr-8 tabular-nums font-mono transition-colors ${
            compact ? 'px-2.5 py-1.5 text-xs' : 'px-3 py-2 text-sm'
          } ${
            error
              ? 'border-rose-500 bg-rose-50/40 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300 focus:outline-none focus:ring-2 focus:ring-rose-500/30'
              : 'border-stone-300 dark:border-[#342C26] bg-white dark:bg-[#14110F] text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-[#C85A32]/30'
          }`}
        />
        <button
          type="button"
          tabIndex={-1}
          onClick={() => setOpen((o) => !o)}
          aria-label="Calendar"
          className="absolute right-1.5 p-1 rounded-md text-stone-400 hover:text-[#C85A32] hover:bg-stone-100 dark:hover:bg-[#26201C] cursor-pointer"
        >
          <Calendar className="h-3.5 w-3.5" />
        </button>
      </div>

      {error && !compact && (
        <div className="mt-1 text-[11px] font-medium text-rose-600 dark:text-rose-400">
          {error}
        </div>
      )}

      {open && (
        <div className="absolute left-0 mt-1.5 z-50 w-64 rounded-2xl border border-[#EAE2D7] dark:border-[#2A231F] bg-white dark:bg-[#1C1815] p-3 shadow-xl">
          <div className="flex items-center justify-between mb-2">
            <button
              type="button"
              onClick={prevMonth}
              className="p-1 rounded-lg hover:bg-stone-100 dark:hover:bg-[#26201C] text-stone-600 dark:text-stone-300 cursor-pointer"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="text-xs font-bold tabular-nums text-stone-800 dark:text-stone-100">
              {pad2(viewMonth)}/{viewYear}
            </span>
            <button
              type="button"
              onClick={nextMonth}
              className="p-1 rounded-lg hover:bg-stone-100 dark:hover:bg-[#26201C] text-stone-600 dark:text-stone-300 cursor-pointer"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-semibold text-stone-400 mb-1">
            <span>T2</span>
            <span>T3</span>
            <span>T4</span>
            <span>T5</span>
            <span>T6</span>
            <span>T7</span>
            <span>CN</span>
          </div>

          <div className="grid grid-cols-7 gap-1 text-center text-xs">
            {Array.from({ length: leadingEmpty }).map((_, i) => (
              <div key={`empty-${i}`} />
            ))}
            {Array.from({ length: daysInViewMonth }).map((_, idx) => {
              const day = idx + 1;
              const iso = `${viewYear}-${pad2(viewMonth)}-${pad2(day)}`;
              const disabled = Boolean((minIso && iso < minIso) || (maxIso && iso > maxIso));
              const isSelected = iso === value;
              const isToday = iso === todayIso;
              return (
                <button
                  key={day}
                  type="button"
                  disabled={disabled}
                  onClick={() => handleSelectDay(day)}
                  className={`h-7 w-7 mx-auto rounded-lg tabular-nums font-medium transition-colors ${
                    disabled
                      ? 'text-stone-300 dark:text-stone-700 cursor-not-allowed'
                      : isSelected
                        ? 'bg-[#C85A32] text-white font-bold cursor-pointer'
                        : isToday
                          ? 'ring-1 ring-[#C85A32] text-[#C85A32] dark:text-[#F0926E] hover:bg-[#F7EFE5] dark:hover:bg-[#26201C] cursor-pointer'
                          : 'text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-[#26201C] cursor-pointer'
                  }`}
                >
                  {day}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
