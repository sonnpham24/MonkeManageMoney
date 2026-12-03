import { Check } from 'lucide-react';
import type { Category } from '../../shared/types';

interface CategoryMultiSelectProps {
  categories: Category[];
  selectedIds: number[];
  onChange: (nextIds: number[]) => void;
  errorText?: string;
}

export function CategoryMultiSelect({
  categories,
  selectedIds,
  onChange,
  errorText,
}: CategoryMultiSelectProps) {
  const toggleCategory = (id: number) => {
    if (selectedIds.includes(id)) {
      onChange(selectedIds.filter((item) => item !== id));
    } else {
      onChange([...selectedIds, id]);
    }
  };

  return (
    <div>
      <div className="flex flex-wrap gap-1.5">
        {categories.map((cat) => {
          const selected = selectedIds.includes(cat.id);
          return (
            <button
              key={cat.id}
              type="button"
              aria-pressed={selected}
              onClick={() => toggleCategory(cat.id)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs transition-all cursor-pointer ${
                selected
                  ? 'border-[#C85A32] bg-[#F7EFE5] text-[#9E3E1B] dark:bg-[#2C211B] dark:text-[#F0926E] font-semibold shadow-2xs'
                  : 'border-stone-200 dark:border-[#342C26] bg-white dark:bg-[#14110F] text-stone-600 dark:text-stone-300 hover:border-stone-400 dark:hover:border-stone-500'
              }`}
            >
              <span
                className="h-2 w-2 rounded-full shrink-0"
                style={{ backgroundColor: cat.color }}
              />
              <span>{cat.name}</span>
              {selected && <Check className="h-3 w-3 shrink-0" />}
            </button>
          );
        })}
      </div>
      {selectedIds.length === 0 && errorText && (
        <div className="mt-1 text-[11px] font-medium text-rose-600 dark:text-rose-400">
          {errorText}
        </div>
      )}
    </div>
  );
}

