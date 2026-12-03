import React, { useState } from 'react';
import { Archive, ArchiveRestore, Pencil, Plus, Trash2 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { Category, CategoryKind } from '../../shared/types';

const COLOR_PALETTE = [
  '#f97316',
  '#3b82f6',
  '#8b5cf6',
  '#ec4899',
  '#ef4444',
  '#14b8a6',
  '#6366f1',
  '#10b981',
  '#22c55e',
  '#06b6d4',
  '#eab308',
  '#64748b',
];

export function CategoriesPage() {
  const { dict, categories, bumpDataVersion, notify } = useApp();
  const [kindTab, setKindTab] = useState<CategoryKind>('expense');
  const [showArchived, setShowArchived] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Category | null>(null);
  const [name, setName] = useState('');
  const [kind, setKind] = useState<CategoryKind>('expense');
  const [color, setColor] = useState('#f97316');

  const visible = categories.filter(
    (c) => c.kind === kindTab && (showArchived || !c.isArchived),
  );

  const openCreate = () => {
    setEditing(null);
    setName('');
    setKind(kindTab);
    setColor(COLOR_PALETTE[0]);
    setModalOpen(true);
  };

  const openEdit = (c: Category) => {
    setEditing(c);
    setName(c.name);
    setKind(c.kind);
    setColor(c.color);
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    if (editing) {
      await window.api.categories.update({
        id: editing.id,
        name: name.trim(),
        icon: editing.icon,
        color,
      });
    } else {
      await window.api.categories.create({
        name: name.trim(),
        kind,
        icon: 'Tag',
        color,
      });
    }
    setModalOpen(false);
    bumpDataVersion();
    notify(dict.common.save);
  };

  const handleArchive = async (c: Category, archived: boolean) => {
    await window.api.categories.archive(c.id, archived);
    bumpDataVersion();
    notify(archived ? dict.common.archive : dict.common.restore);
  };

  const handleRemove = async (c: Category) => {
    const res = await window.api.categories.remove(c.id);
    if (res.action === 'must_archive') {
      notify(dict.categories.archiveReason, 'info');
      return;
    }
    bumpDataVersion();
    notify(dict.common.delete);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">
          {dict.categories.title}
        </h1>
        <div className="flex items-center gap-3">
          <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={showArchived}
              onChange={(e) => setShowArchived(e.target.checked)}
              className="rounded"
            />
            <span>{dict.common.showArchived}</span>
          </label>
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-2 rounded-xl bg-[#C85A32] hover:bg-[#B24B26] px-4 py-2 text-sm font-semibold text-white"
          >
            <Plus className="h-4 w-4" />
            <span>{dict.categories.newCategory}</span>
          </button>
        </div>
      </div>

      <div className="inline-flex rounded-xl bg-white dark:bg-[#1C1815] border border-[#EAE2D7] dark:border-[#2A231F] p-1">
        {(['expense', 'income'] as CategoryKind[]).map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => setKindTab(k)}
            className={`rounded-lg px-4 py-1.5 text-sm font-semibold ${kindTab === k
                ? 'bg-[#C85A32] text-white'
                : 'text-stone-600 dark:text-stone-300'
              }`}
          >
            {dict.txTypes[k]}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {visible.map((c) => {
          const used = (c.transactionCount ?? 0) > 0;
          return (
            <div
              key={c.id}
              className={`rounded-2xl border p-4 flex items-center justify-between gap-3 ${c.isArchived
                  ? 'border-[#EAE2D7] dark:border-[#2A231F] bg-stone-100/70 dark:bg-[#1C1815]/40 opacity-75'
                  : 'border-[#EAE2D7] dark:border-[#2A231F] bg-white dark:bg-[#1C1815]'
                }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <span
                  className="h-4 w-4 rounded-full shrink-0"
                  style={{ backgroundColor: c.color }}
                />
                <div className="min-w-0">
                  <div className="font-semibold text-sm text-slate-900 dark:text-slate-100 truncate">
                    {c.name}
                  </div>
                  <div className="text-xs text-slate-400">
                    {c.transactionCount ?? 0} {dict.nav.transactions.toLowerCase()}
                    {c.isArchived ? ` • ${dict.common.archived}` : ''}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => openEdit(c)}
                  className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <Pencil className="h-4 w-4" />
                </button>
                {c.isArchived ? (
                  <button
                    type="button"
                    title={dict.common.restore}
                    onClick={() => void handleArchive(c, false)}
                    className="p-1.5 rounded-lg text-[#C85A32] hover:bg-[#F7EFE5] dark:hover:bg-[#2C211B]"
                  >
                    <ArchiveRestore className="h-4 w-4" />
                  </button>
                ) : used ? (
                  <button
                    type="button"
                    title={dict.categories.archiveReason}
                    onClick={() => void handleArchive(c, true)}
                    className="p-1.5 rounded-lg text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-950/40"
                  >
                    <Archive className="h-4 w-4" />
                  </button>
                ) : (
                  <button
                    type="button"
                    title={dict.common.delete}
                    onClick={() => void handleRemove(c)}
                    className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-xl">
            <h2 className="text-lg font-bold mb-4">
              {editing ? dict.categories.editCategory : dict.categories.newCategory}
            </h2>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-medium mb-1">{dict.categories.name}</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                />
              </div>
              {!editing && (
                <div>
                  <label className="block text-xs font-medium mb-1">{dict.categories.kind}</label>
                  <select
                    value={kind}
                    onChange={(e) => setKind(e.target.value as CategoryKind)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                  >
                    <option value="expense">{dict.txTypes.expense}</option>
                    <option value="income">{dict.txTypes.income}</option>
                  </select>
                </div>
              )}
              <div>
                <label className="block text-xs font-medium mb-2">{dict.categories.color}</label>
                <div className="flex flex-wrap gap-2">
                  {COLOR_PALETTE.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => setColor(hex)}
                      className={`h-7 w-7 rounded-full border-2 ${color === hex ? 'border-slate-900 dark:border-white scale-110' : 'border-transparent'
                        }`}
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-xl border border-slate-300 dark:border-slate-700 px-4 py-2 text-sm"
                >
                  {dict.common.cancel}
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-[#C85A32] hover:bg-[#B24B26] px-4 py-2 text-sm font-semibold text-white"
                >
                  {dict.common.save}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

