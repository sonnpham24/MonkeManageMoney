import React, { useEffect, useRef, useState } from 'react';
import { Calculator } from 'lucide-react';
import {
  evaluateMoneyExpression,
  formatMoneyExpressionInput,
  formatNumberWithDots,
  normalizeFormattedExpression,
} from '../../shared/expressionParser';
import { formatMoney, getCurrencyDecimals } from '../../shared/currency';
import type { Language } from '../../shared/types';

interface QuickAmountInputProps {
  value: number | null;
  onChange: (val: number | null) => void;
  currency: string;
  language: Language;
  placeholder?: string;
  id?: string;
  autoFocus?: boolean;
  hint?: string;
  allowZero?: boolean;
  allowNegative?: boolean;
}

export function QuickAmountInput({
  value,
  onChange,
  currency,
  language,
  placeholder = '0',
  id,
  autoFocus,
  hint,
  allowZero = false,
  allowNegative = false,
}: QuickAmountInputProps) {
  const allowDecimals = getCurrencyDecimals(currency) > 0;
  const inputRef = useRef<HTMLInputElement | null>(null);

  const [text, setText] = useState<string>(() => {
    if (value == null) return '';
    if (value === 0 && !allowZero) return '';
    return formatNumberWithDots(value, allowDecimals);
  });
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const normalized = normalizeFormattedExpression(text, allowDecimals);
    const parsed = normalized ? evaluateMoneyExpression(normalized) : null;

    if (value == null || (value === 0 && !allowZero)) {
      if (text !== '' && parsed && parsed.ok && parsed.value === 0 && !allowZero) {
        setText('');
      }
      if (value == null && text !== '' && parsed && parsed.ok) {
        setText('');
      }
    } else if (!parsed || !parsed.ok || parsed.value !== value) {
      setText(formatNumberWithDots(value, allowDecimals));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, allowDecimals, allowZero]);

  const trimmed = text.trim();
  // Leading '-' for negative balance is not a multi-term expression
  const expressionBody = trimmed.startsWith('-') ? trimmed.slice(1) : trimmed;
  const hasOperator = /[+\-*/()]/.test(expressionBody);
  const normalizedExpr = normalizeFormattedExpression(text, allowDecimals);
  const evalResult = normalizedExpr.trim() ? evaluateMoneyExpression(normalizedExpr) : null;

  const commitExpression = () => {
    if (!text.trim()) {
      setError(null);
      onChange(allowZero ? 0 : null);
      return;
    }
    const res = evaluateMoneyExpression(normalizeFormattedExpression(text, allowDecimals));
    if (res.ok) {
      if (!allowNegative && res.value < 0) {
        setError(language === 'vi' ? 'Số tiền không được âm' : 'Amount cannot be negative');
        return;
      }
      setError(null);
      setText(formatNumberWithDots(res.value, allowDecimals));
      onChange(res.value);
    } else {
      setError(language === 'vi' ? 'Biểu thức số không hợp lệ' : 'Invalid math expression');
    }
  };

  const handleTextChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const rawVal = e.target.value;
    const caret = e.target.selectionStart ?? rawVal.length;
    const nonDotBeforeCaret = rawVal.slice(0, caret).replace(/\./g, '').length;

    const formatted = formatMoneyExpressionInput(rawVal, allowDecimals);
    setText(formatted);
    setError(null);

    if (document.activeElement === e.target) {
      requestAnimationFrame(() => {
        const el = inputRef.current;
        if (!el) return;
        let seen = 0;
        let nextPos = formatted.length;
        for (let i = 0; i < formatted.length; i++) {
          if (formatted[i] !== '.') seen++;
          if (seen >= nonDotBeforeCaret) {
            nextPos = i + 1;
            break;
          }
        }
        if (nonDotBeforeCaret === 0) nextPos = 0;
        try {
          el.setSelectionRange(nextPos, nextPos);
        } catch {
          // ignore selection errors on non-selectable states
        }
      });
    }

    if (!formatted.trim()) {
      onChange(allowZero ? 0 : null);
      return;
    }
    const res = evaluateMoneyExpression(normalizeFormattedExpression(formatted, allowDecimals));
    if (res.ok && (allowNegative || res.value >= 0)) {
      onChange(res.value);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && hasOperator) {
      e.preventDefault();
      commitExpression();
    }
  };

  return (
    <div>
      <div className="relative">
        <input
          ref={inputRef}
          id={id}
          type="text"
          inputMode="decimal"
          autoFocus={autoFocus}
          value={text}
          onChange={handleTextChange}
          onBlur={commitExpression}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          className="w-full rounded-lg border border-stone-300 dark:border-[#342C26] bg-white dark:bg-[#14110F] px-3 py-2 pr-20 text-base font-semibold tabular-nums text-stone-900 dark:text-stone-100 focus:border-[#C85A32] focus:outline-none focus:ring-2 focus:ring-[#C85A32]/20"
        />
        <div className="absolute inset-y-0 right-2 flex items-center gap-1.5 text-xs font-medium text-stone-500 dark:text-stone-400 pointer-events-none">
          {hasOperator && <Calculator className="h-3.5 w-3.5 text-[#C85A32]" />}
          <span>{currency}</span>
        </div>
      </div>

      {hasOperator && evalResult && evalResult.ok && (
        <p className="mt-1 text-xs font-medium text-[#B24B26] dark:text-[#F0926E] tabular-nums">
          = {formatMoney(evalResult.value, currency, language)}
        </p>
      )}
      {error && <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">{error}</p>}
      {!error && !hasOperator && hint && (
        <p className="mt-1 text-xs text-stone-500 dark:text-stone-400">{hint}</p>
      )}
    </div>
  );
}
