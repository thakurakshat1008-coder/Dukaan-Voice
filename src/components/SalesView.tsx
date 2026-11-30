import { useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  Edit3,
  Plus,
  QrCode,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type { PaymentMode, Transaction, TransactionType } from '../types';
import {
  formatINR,
  formatRelativeTime,
  validatePositiveAmount,
} from '../lib/businessLogic';
import { AnimatedNumber, WordReveal } from './WordReveal';

interface SalesViewProps {
  transactions: Transaction[];
  todaySales: number;
  todayExpenses: number;
  todayUpiTotal: number;
  todayCashTotal: number;
  onAddTransaction: (tx: {
    type: 'sale' | 'expense';
    amount: number;
    description: string;
    paymentMode: PaymentMode;
  }) => void;
  onUpdateTransaction: (
    id: string,
    updates: { amount: number; description: string; paymentMode: PaymentMode },
  ) => void;
  onDeleteTransaction: (id: string) => void;
  onOpenPaymentModal: () => void;
}

export function SalesView({
  transactions,
  todaySales,
  todayExpenses,
  todayUpiTotal,
  todayCashTotal,
  onAddTransaction,
  onUpdateTransaction,
  onDeleteTransaction,
  onOpenPaymentModal,
}: SalesViewProps) {
  const [filter, setFilter] = useState<'all' | 'sale' | 'expense' | 'upi' | 'cash'>('all');
  const [search, setSearch] = useState('');
  const [showAddForm, setShowAddForm] = useState(false);

  // Add form state
  const [txType, setTxType] = useState<'sale' | 'expense'>('sale');
  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');
  const [paymentMode, setPaymentMode] = useState<PaymentMode>('cash');
  const [formError, setFormError] = useState<string | null>(null);

  // Inline edit state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editAmount, setEditAmount] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editMode, setEditMode] = useState<PaymentMode>('cash');
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return transactions.filter((tx) => {
      if (filter === 'sale' && tx.type !== 'sale') return false;
      if (filter === 'expense' && tx.type !== 'expense') return false;
      if (filter === 'upi' && tx.paymentMode !== 'upi') return false;
      if (filter === 'cash' && tx.paymentMode !== 'cash') return false;
      if (q) {
        const hay = `${tx.description} ${tx.customerName ?? ''} ${tx.paymentMode} ${tx.referenceId ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [transactions, filter, search]);

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const validAmt = validatePositiveAmount(amount);
    if (!validAmt) {
      setFormError('Please enter a valid positive amount in ₹.');
      return;
    }
    if (!description.trim()) {
      setFormError('Please enter a short description for this entry.');
      return;
    }
    onAddTransaction({
      type: txType,
      amount: validAmt,
      description: description.trim(),
      paymentMode,
    });
    setAmount('');
    setDescription('');
    setShowAddForm(false);
  };

  const startEdit = (tx: Transaction) => {
    setEditingId(tx.id);
    setEditAmount(String(tx.amount));
    setEditDesc(tx.description);
    setEditMode(tx.paymentMode);
  };

  const saveEdit = (id: string) => {
    const validAmt = validatePositiveAmount(editAmount);
    if (!validAmt || !editDesc.trim()) return;
    onUpdateTransaction(id, {
      amount: validAmt,
      description: editDesc.trim(),
      paymentMode: editMode,
    });
    setEditingId(null);
  };

  const labelForType = (type: TransactionType) => {
    switch (type) {
      case 'sale':
        return 'Sale';
      case 'expense':
        return 'Expense';
      case 'udhaar_given':
        return 'Udhaar Given';
      case 'udhaar_payment':
        return 'Udhaar Collected';
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <WordReveal
            as="h1"
            text="Sales & Payments Ledger"
            className="text-2xl sm:text-3xl font-bold text-stone-900 dark:text-white"
          />
          <p className="text-sm text-stone-600 dark:text-slate-400 mt-1">
            Track daily counter sales, UPI collections, and shop expenses
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onOpenPaymentModal}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <QrCode className="w-4 h-4" />
            Collect UPI / Cash
          </button>
          <button
            type="button"
            onClick={() => setShowAddForm((v) => !v)}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Add Entry
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: "Today's Sales", val: todaySales, cls: 'text-emerald-700 dark:text-emerald-400' },
          { label: 'UPI Collected Today', val: todayUpiTotal, cls: 'text-blue-700 dark:text-blue-400' },
          { label: 'Cash Collected Today', val: todayCashTotal, cls: 'text-stone-900 dark:text-white' },
          { label: "Today's Expenses", val: todayExpenses, cls: 'text-red-600 dark:text-red-400' },
        ].map((kpi) => (
          <div
            key={kpi.label}
            className="rounded-2xl bg-white dark:bg-[#131B24] border border-[#E6E2D8] dark:border-[#263241] p-4"
          >
            <span className="text-xs text-stone-500 dark:text-slate-400 block">
              {kpi.label}
            </span>
            <AnimatedNumber
              value={kpi.val}
              className={`mt-1.5 block font-mono text-2xl font-bold ${kpi.cls}`}
            />
          </div>
        ))}
      </div>

      {/* Add Entry Form */}
      {showAddForm && (
        <form
          onSubmit={handleAddSubmit}
          className="rounded-2xl bg-white dark:bg-[#131B24] border border-[#E6E2D8] dark:border-[#263241] p-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-stone-900 dark:text-white">
              Record Manual Sale or Expense
            </h2>
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              aria-label="Close add entry form"
              className="p-1.5 rounded-lg text-stone-500 hover:bg-stone-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3.5">
            <label className="text-xs font-medium text-stone-700 dark:text-slate-300">
              Entry Type
              <select
                value={txType}
                onChange={(e) => setTxType(e.target.value as 'sale' | 'expense')}
                className="mt-1.5 w-full px-3 py-2 rounded-xl bg-[#FAF9F5] dark:bg-[#0F172A] border border-[#DCD7CA] dark:border-[#2E3C4E] text-sm text-stone-900 dark:text-white"
              >
                <option value="sale">Sale (+Income)</option>
                <option value="expense">Expense (-Outflow)</option>
              </select>
            </label>

            <label className="text-xs font-medium text-stone-700 dark:text-slate-300">
              Amount (₹)
              <input
                type="number"
                min="1"
                step="any"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="1500"
                className="mt-1.5 w-full px-3 py-2 rounded-xl bg-[#FAF9F5] dark:bg-[#0F172A] border border-[#DCD7CA] dark:border-[#2E3C4E] text-sm font-mono text-stone-900 dark:text-white"
              />
            </label>

            <label className="text-xs font-medium text-stone-700 dark:text-slate-300">
              Payment Mode
              <select
                value={paymentMode}
                onChange={(e) => setPaymentMode(e.target.value as PaymentMode)}
                className="mt-1.5 w-full px-3 py-2 rounded-xl bg-[#FAF9F5] dark:bg-[#0F172A] border border-[#DCD7CA] dark:border-[#2E3C4E] text-sm text-stone-900 dark:text-white"
              >
                <option value="cash">Cash</option>
                <option value="upi">UPI / QR</option>
                <option value="card">Card</option>
              </select>
            </label>

            <label className="text-xs font-medium text-stone-700 dark:text-slate-300">
              Description
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="e.g. Evening grocery counter"
                className="mt-1.5 w-full px-3 py-2 rounded-xl bg-[#FAF9F5] dark:bg-[#0F172A] border border-[#DCD7CA] dark:border-[#2E3C4E] text-sm text-stone-900 dark:text-white"
              />
            </label>
          </div>

          {formError && (
            <p className="text-xs text-red-600 dark:text-red-400 flex items-center gap-1.5">
              <AlertCircle className="w-4 h-4 shrink-0" />
              {formError}
            </p>
          )}

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="px-4 py-2 rounded-xl border border-stone-300 dark:border-slate-700 text-stone-700 dark:text-slate-300 text-xs font-medium cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer"
            >
              Save Transaction
            </button>
          </div>
        </form>
      )}

      {/* Filter & Search Toolbar + Table */}
      <div className="rounded-2xl bg-white dark:bg-[#131B24] border border-[#E6E2D8] dark:border-[#263241] overflow-hidden">
        <div className="p-4 border-b border-[#E6E2D8] dark:border-[#263241] flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center gap-1 p-1 rounded-xl bg-[#F3F1EA] dark:bg-[#1A2430] overflow-x-auto">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'sale', label: 'Sales' },
                { id: 'expense', label: 'Expenses' },
                { id: 'upi', label: 'UPI' },
                { id: 'cash', label: 'Cash' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  filter === tab.id
                    ? 'bg-white dark:bg-slate-900 text-stone-900 dark:text-white shadow-xs'
                    : 'text-stone-600 dark:text-slate-400 hover:text-stone-900 dark:hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative w-full md:w-72">
            <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search description, customer, ref..."
              aria-label="Search transactions"
              className="w-full pl-9 pr-3 py-2 rounded-xl bg-[#FAF9F5] dark:bg-[#0F172A] border border-[#DCD7CA] dark:border-[#2E3C4E] text-xs text-stone-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#ECE8DF] dark:divide-[#222D3B] text-xs font-medium text-stone-500 dark:text-slate-400 bg-[#FAF9F5] dark:bg-[#0F172A]">
                <th className="py-3 px-4">Description</th>
                <th className="py-3 px-4">Type & Mode</th>
                <th className="py-3 px-4">Time</th>
                <th className="py-3 px-4 text-right">Amount</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#ECE8DF] dark:divide-[#222D3B] text-sm">
              {filtered.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    className="py-10 text-center text-sm text-stone-500 dark:text-slate-400"
                  >
                    No transactions match this filter.
                  </td>
                </tr>
              ) : (
                filtered.map((tx) => {
                  const isEditing = editingId === tx.id;
                  const isConfirmDelete = deleteConfirmId === tx.id;
                  return (
                    <tr
                      key={tx.id}
                      className="hover:bg-[#FAF9F5] dark:hover:bg-[#1A2430]/50 transition-colors"
                    >
                      <td className="py-3 px-4">
                        {isEditing ? (
                          <input
                            type="text"
                            value={editDesc}
                            onChange={(e) => setEditDesc(e.target.value)}
                            className="w-full px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-stone-300 dark:border-slate-700 text-xs text-stone-900 dark:text-white"
                          />
                        ) : (
                          <div>
                            <p className="font-medium text-stone-900 dark:text-slate-100">
                              {tx.description}
                            </p>
                            <p className="text-xs text-stone-500 dark:text-slate-400">
                              {tx.source === 'voice'
                                ? 'Voice Entry'
                                : tx.source === 'upi_terminal'
                                  ? `UPI Terminal${tx.referenceId ? ` · ${tx.referenceId}` : ''}`
                                  : 'Manual Entry'}
                              {tx.customerName ? ` · ${tx.customerName}` : ''}
                            </p>
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-xs text-stone-600 dark:text-slate-300 whitespace-nowrap">
                        {isEditing ? (
                          <select
                            value={editMode}
                            onChange={(e) =>
                              setEditMode(e.target.value as PaymentMode)
                            }
                            className="px-2 py-1 rounded-lg bg-white dark:bg-slate-900 border border-stone-300 dark:border-slate-700 text-xs"
                          >
                            <option value="cash">Cash</option>
                            <option value="upi">UPI</option>
                            <option value="card">Card</option>
                            <option value="udhaar">Udhaar</option>
                          </select>
                        ) : (
                          <span>
                            {labelForType(tx.type)} · {tx.paymentMode.toUpperCase()}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-xs text-stone-500 dark:text-slate-400 whitespace-nowrap">
                        {formatRelativeTime(tx.timestamp)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-semibold tabular-nums whitespace-nowrap">
                        {isEditing ? (
                          <input
                            type="number"
                            min="1"
                            value={editAmount}
                            onChange={(e) => setEditAmount(e.target.value)}
                            className="w-24 px-2 py-1 text-right rounded-lg bg-white dark:bg-slate-900 border border-stone-300 dark:border-slate-700 text-xs font-mono"
                          />
                        ) : (
                          <span
                            className={
                              tx.type === 'expense'
                                ? 'text-red-600 dark:text-red-400'
                                : tx.type === 'udhaar_given'
                                  ? 'text-amber-700 dark:text-amber-400'
                                  : 'text-emerald-700 dark:text-emerald-400'
                            }
                          >
                            {tx.type === 'expense' ? '-' : '+'}
                            {formatINR(tx.amount)}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        {isEditing ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => saveEdit(tx.id)}
                              aria-label="Save transaction edit"
                              className="p-1.5 rounded-lg bg-emerald-700 text-white cursor-pointer"
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingId(null)}
                              aria-label="Cancel transaction edit"
                              className="p-1.5 rounded-lg border border-stone-300 dark:border-slate-700 text-stone-600 dark:text-slate-300 cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : isConfirmDelete ? (
                          <div className="inline-flex items-center gap-1.5 text-xs">
                            <button
                              type="button"
                              onClick={() => {
                                onDeleteTransaction(tx.id);
                                setDeleteConfirmId(null);
                              }}
                              className="px-2 py-1 rounded-lg bg-red-600 text-white font-medium cursor-pointer"
                            >
                              Delete
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteConfirmId(null)}
                              className="px-2 py-1 rounded-lg border border-stone-300 dark:border-slate-700 text-stone-600 dark:text-slate-300 cursor-pointer"
                            >
                              Keep
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => startEdit(tx)}
                              aria-label={`Edit transaction ${tx.description}`}
                              className="p-1.5 rounded-lg text-stone-500 hover:text-stone-900 dark:hover:text-white hover:bg-stone-100 dark:hover:bg-slate-800 cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteConfirmId(tx.id)}
                              aria-label={`Delete transaction ${tx.description}`}
                              className="p-1.5 rounded-lg text-stone-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
