import { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowDownLeft,
  ArrowUpRight,
  Check,
  MessageCircle,
  Phone,
  Plus,
  Search,
  Send,
  UserPlus,
  X,
} from 'lucide-react';
import type {
  LanguageMode,
  PaymentMode,
  Transaction,
  UdhaarCustomer,
} from '../types';
import {
  formatINR,
  formatRelativeTime,
  validatePositiveAmount,
} from '../lib/businessLogic';
import type { ReminderChannel, ReminderTone } from '../lib/reminderTemplates';
import { AnimatedNumber, WordReveal } from './WordReveal';
import { UdhaarReminderModal } from './UdhaarReminderModal';

interface UdhaarViewProps {
  customers: UdhaarCustomer[];
  transactions: Transaction[];
  totalOutstanding: number;
  shopName: string;
  ownerName: string;
  upiId: string;
  defaultLanguage: LanguageMode;
  aiConfigured: boolean;
  onAddCustomer: (payload: { name: string; phone: string; note: string }) => void;
  onRecordUdhaarChange: (payload: {
    customerId: string;
    kind: 'udhaar_given' | 'udhaar_payment';
    amount: number;
    paymentMode: PaymentMode;
    description: string;
  }) => void;
  onLogReminder: (payload: {
    customerId: string;
    channel: ReminderChannel;
    language: LanguageMode;
    tone: ReminderTone;
    message: string;
  }) => void;
  onUpdateCustomerPhone: (customerId: string, phone: string) => void;
}

export function UdhaarView({
  customers,
  transactions,
  totalOutstanding,
  shopName,
  ownerName,
  upiId,
  defaultLanguage,
  aiConfigured,
  onAddCustomer,
  onRecordUdhaarChange,
  onLogReminder,
  onUpdateCustomerPhone,
}: UdhaarViewProps) {
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string>(customers[0]?.id ?? '');
  const [showAddCustomer, setShowAddCustomer] = useState(false);
  const [reminderModal, setReminderModal] = useState<{
    open: boolean;
    mode: 'single' | 'batch';
    customerId?: string;
  }>({ open: false, mode: 'batch' });

  // Add customer form
  const [newName, setNewName] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newNote, setNewNote] = useState('');
  const [custError, setCustError] = useState<string | null>(null);

  // Record credit / payment action with confirmation step
  const [actionKind, setActionKind] = useState<
    'udhaar_given' | 'udhaar_payment' | null
  >(null);
  const [actionAmount, setActionAmount] = useState('');
  const [actionMode, setActionMode] = useState<PaymentMode>('upi');
  const [actionNote, setActionNote] = useState('');
  const [awaitingConfirm, setAwaitingConfirm] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const filteredCustomers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...customers]
      .sort((a, b) => b.balance - a.balance)
      .filter((c) => {
        if (!q) return true;
        return (
          c.name.toLowerCase().includes(q) ||
          c.phone.toLowerCase().includes(q) ||
          (c.note ?? '').toLowerCase().includes(q)
        );
      });
  }, [customers, search]);

  const selectedCustomer =
    customers.find((c) => c.id === selectedId) ?? filteredCustomers[0] ?? null;

  const customerHistory = useMemo(() => {
    if (!selectedCustomer) return [];
    return transactions.filter(
      (tx) =>
        tx.customerId === selectedCustomer.id ||
        (tx.customerName &&
          tx.customerName.toLowerCase() ===
            selectedCustomer.name.toLowerCase()),
    );
  }, [transactions, selectedCustomer]);

  const handleAddCustomer = (e: React.FormEvent) => {
    e.preventDefault();
    setCustError(null);
    if (!newName.trim() || newName.trim().length < 2) {
      setCustError('Please enter a valid customer name.');
      return;
    }
    onAddCustomer({
      name: newName.trim(),
      phone: newPhone.trim() || 'Not added',
      note: newNote.trim(),
    });
    setNewName('');
    setNewPhone('');
    setNewNote('');
    setShowAddCustomer(false);
  };

  const openAction = (kind: 'udhaar_given' | 'udhaar_payment') => {
    setActionKind(kind);
    setActionAmount('');
    setActionNote('');
    setActionMode(kind === 'udhaar_given' ? 'udhaar' : 'upi');
    setAwaitingConfirm(false);
    setActionError(null);
  };

  const handleActionProceed = (e: React.FormEvent) => {
    e.preventDefault();
    setActionError(null);
    const valid = validatePositiveAmount(actionAmount);
    if (!valid) {
      setActionError('Enter a valid positive amount in ₹.');
      return;
    }
    setAwaitingConfirm(true);
  };

  const handleActionConfirm = () => {
    if (!selectedCustomer || !actionKind) return;
    const valid = validatePositiveAmount(actionAmount);
    if (!valid) return;
    onRecordUdhaarChange({
      customerId: selectedCustomer.id,
      kind: actionKind,
      amount: valid,
      paymentMode: actionKind === 'udhaar_given' ? 'udhaar' : actionMode,
      description:
        actionNote.trim() ||
        (actionKind === 'udhaar_given'
          ? `${selectedCustomer.name} ko udhaar diya`
          : `${selectedCustomer.name} udhaar payment (${actionMode.toUpperCase()})`),
    });
    setActionKind(null);
    setAwaitingConfirm(false);
    setActionAmount('');
    setActionNote('');
  };

  const dueCount = customers.filter((c) => c.balance > 0).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <WordReveal
            as="h1"
            text="Udhaar Credit Khata"
            className="text-2xl sm:text-3xl font-bold text-stone-900 dark:text-white"
          />
          <p className="text-sm text-stone-600 dark:text-slate-400 mt-1">
            Customer credit balances, repayment history, and safe confirmed updates
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {dueCount > 0 && (
            <button
              type="button"
              onClick={() =>
                setReminderModal({
                  open: true,
                  mode: 'batch',
                  customerId:
                    selectedCustomer && selectedCustomer.balance > 0
                      ? selectedCustomer.id
                      : undefined,
                })
              }
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Send className="w-4 h-4" />
              Send Reminders ({dueCount})
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowAddCustomer((v) => !v)}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <UserPlus className="w-4 h-4" />
            Add Customer
          </button>
        </div>
      </div>

      {/* Summary Bar */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-2xl bg-white dark:bg-[#131B24] border border-[#E6E2D8] dark:border-[#263241] p-4">
          <span className="text-xs text-stone-500 dark:text-slate-400">
            Total Outstanding Udhaar
          </span>
          <AnimatedNumber
            value={totalOutstanding}
            className="mt-1.5 block font-mono text-2xl font-bold text-amber-700 dark:text-amber-400"
          />
        </div>
        <div className="rounded-2xl bg-white dark:bg-[#131B24] border border-[#E6E2D8] dark:border-[#263241] p-4">
          <span className="text-xs text-stone-500 dark:text-slate-400">
            Customers with Pending Due
          </span>
          <p className="mt-1.5 font-mono text-2xl font-bold text-stone-900 dark:text-white tabular-nums">
            {dueCount} <span className="text-sm font-normal text-stone-500">/ {customers.length}</span>
          </p>
        </div>
        <div className="rounded-2xl bg-white dark:bg-[#131B24] border border-[#E6E2D8] dark:border-[#263241] p-4">
          <span className="text-xs text-stone-500 dark:text-slate-400">
            Voice Shortcut
          </span>
          <p className="mt-1.5 text-sm font-medium text-stone-800 dark:text-slate-200">
            “Rahul ko 300 rupaye udhaar diya”
          </p>
        </div>
      </div>

      {showAddCustomer && (
        <form
          onSubmit={handleAddCustomer}
          className="rounded-2xl bg-white dark:bg-[#131B24] border border-[#E6E2D8] dark:border-[#263241] p-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-stone-900 dark:text-white">
              Add New Khata Customer
            </h2>
            <button
              type="button"
              onClick={() => setShowAddCustomer(false)}
              aria-label="Close add customer form"
              className="p-1.5 rounded-lg text-stone-500 hover:bg-stone-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <label className="text-xs font-medium text-stone-700 dark:text-slate-300">
              Customer Name
              <input
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="e.g. Suresh Yadav"
                className="mt-1.5 w-full px-3 py-2 rounded-xl bg-[#FAF9F5] dark:bg-[#0F172A] border border-[#DCD7CA] dark:border-[#2E3C4E] text-sm text-stone-900 dark:text-white"
              />
            </label>
            <label className="text-xs font-medium text-stone-700 dark:text-slate-300">
              Phone Number
              <input
                type="tel"
                value={newPhone}
                onChange={(e) => setNewPhone(e.target.value)}
                placeholder="+91 98XXX XXXXX"
                className="mt-1.5 w-full px-3 py-2 rounded-xl bg-[#FAF9F5] dark:bg-[#0F172A] border border-[#DCD7CA] dark:border-[#2E3C4E] text-sm text-stone-900 dark:text-white"
              />
            </label>
            <label className="text-xs font-medium text-stone-700 dark:text-slate-300">
              Account Note
              <input
                type="text"
                value={newNote}
                onChange={(e) => setNewNote(e.target.value)}
                placeholder="e.g. Monthly groceries"
                className="mt-1.5 w-full px-3 py-2 rounded-xl bg-[#FAF9F5] dark:bg-[#0F172A] border border-[#DCD7CA] dark:border-[#2E3C4E] text-sm text-stone-900 dark:text-white"
              />
            </label>
          </div>
          {custError && (
            <p className="text-xs text-red-600 dark:text-red-400 flex items-center gap-1.5">
              <AlertCircle className="w-4 h-4 shrink-0" />
              {custError}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAddCustomer(false)}
              className="px-4 py-2 rounded-xl border border-stone-300 dark:border-slate-700 text-stone-700 dark:text-slate-300 text-xs font-medium cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer"
            >
              Save Customer
            </button>
          </div>
        </form>
      )}

      {/* Master-Detail Khata Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Customer Directory */}
        <div className="lg:col-span-5 rounded-2xl bg-white dark:bg-[#131B24] border border-[#E6E2D8] dark:border-[#263241] overflow-hidden flex flex-col">
          <div className="p-4 border-b border-[#E6E2D8] dark:border-[#263241]">
            <div className="relative">
              <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search customer by name or phone..."
                aria-label="Search udhaar customers"
                className="w-full pl-9 pr-3 py-2 rounded-xl bg-[#FAF9F5] dark:bg-[#0F172A] border border-[#DCD7CA] dark:border-[#2E3C4E] text-xs text-stone-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
          </div>

          <ul className="divide-y divide-[#ECE8DF] dark:divide-[#222D3B] max-h-[500px] overflow-y-auto">
            {filteredCustomers.map((c) => {
              const isSelected = selectedCustomer?.id === c.id;
              return (
                <li key={c.id}>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedId(c.id);
                      setActionKind(null);
                    }}
                    className={`w-full text-left px-4 py-3.5 flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-emerald-50/70 dark:bg-emerald-950/35'
                        : 'hover:bg-[#FAF9F5] dark:hover:bg-[#1A2430]/60'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-stone-900 dark:text-white truncate">
                        {c.name}
                      </p>
                      <p className="text-xs text-stone-500 dark:text-slate-400 truncate mt-0.5">
                        {c.phone} · {formatRelativeTime(c.lastActivity)}
                        {c.lastReminderSentAt
                          ? ` · Reminded ${formatRelativeTime(c.lastReminderSentAt)}`
                          : ''}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p
                        className={`font-mono text-sm font-bold tabular-nums ${
                          c.balance > 0
                            ? 'text-amber-700 dark:text-amber-400'
                            : 'text-emerald-700 dark:text-emerald-400'
                        }`}
                      >
                        {formatINR(c.balance)}
                      </p>
                      <p className="text-[11px] text-stone-500 dark:text-slate-400">
                        {c.balance > 0 ? 'Due' : 'Settled'}
                      </p>
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>

        {/* Selected Customer Ledger */}
        <div className="lg:col-span-7 rounded-2xl bg-white dark:bg-[#131B24] border border-[#E6E2D8] dark:border-[#263241] p-5 sm:p-6 flex flex-col justify-between">
          {selectedCustomer ? (
            <div className="space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-4 border-b border-[#E6E2D8] dark:border-[#263241]">
                <div>
                  <h2 className="text-xl font-bold text-stone-900 dark:text-white">
                    {selectedCustomer.name}
                  </h2>
                  <p className="text-xs text-stone-500 dark:text-slate-400 mt-1 flex items-center gap-1.5 flex-wrap">
                    <Phone className="w-3.5 h-3.5 shrink-0" />
                    <span>{selectedCustomer.phone}</span>
                    {selectedCustomer.note ? ` · ${selectedCustomer.note}` : ''}
                    {selectedCustomer.lastReminderSentAt && (
                      <span className="text-blue-700 dark:text-blue-400 font-medium">
                        · Reminded {formatRelativeTime(selectedCustomer.lastReminderSentAt)}
                        {selectedCustomer.lastReminderChannel
                          ? ` via ${selectedCustomer.lastReminderChannel.toUpperCase()}`
                          : ''}
                      </span>
                    )}
                  </p>
                </div>
                <div className="sm:text-right">
                  <span className="text-xs text-stone-500 dark:text-slate-400 block">
                    Current Balance Due
                  </span>
                  <AnimatedNumber
                    value={selectedCustomer.balance}
                    className={`font-mono text-2xl font-bold ${
                      selectedCustomer.balance > 0
                        ? 'text-amber-700 dark:text-amber-400'
                        : 'text-emerald-700 dark:text-emerald-400'
                    }`}
                  />
                </div>
              </div>

              {/* Action buttons */}
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => openAction('udhaar_given')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  Give Udhaar (+Credit)
                </button>
                <button
                  type="button"
                  onClick={() => openAction('udhaar_payment')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Check className="w-4 h-4" />
                  Record Payment (-Settle)
                </button>
                {selectedCustomer.balance > 0 && (
                  <button
                    type="button"
                    aria-label={`Send payment reminder to ${selectedCustomer.name} via WhatsApp or SMS`}
                    onClick={() =>
                      setReminderModal({
                        open: true,
                        mode: 'single',
                        customerId: selectedCustomer.id,
                      })
                    }
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <MessageCircle className="w-4 h-4" />
                    Remind (WhatsApp / SMS)
                  </button>
                )}
              </div>

              {/* Action Form + Confirmation Step */}
              {actionKind && (
                <div className="p-4 rounded-xl bg-[#FAF9F5] dark:bg-[#0F172A] border border-[#DCD7CA] dark:border-[#2E3C4E] space-y-3.5">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-stone-900 dark:text-white">
                      {actionKind === 'udhaar_given'
                        ? `Add Credit to ${selectedCustomer.name}`
                        : `Record Payment from ${selectedCustomer.name}`}
                    </h3>
                    <button
                      type="button"
                      onClick={() => setActionKind(null)}
                      aria-label="Cancel udhaar action"
                      className="p-1 text-stone-500 hover:text-stone-900 dark:hover:text-white cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  {!awaitingConfirm ? (
                    <form onSubmit={handleActionProceed} className="space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <label className="text-xs font-medium text-stone-700 dark:text-slate-300">
                          Amount (₹)
                          <input
                            type="number"
                            min="1"
                            step="any"
                            value={actionAmount}
                            onChange={(e) => setActionAmount(e.target.value)}
                            placeholder="e.g. 300"
                            className="mt-1 w-full px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-stone-300 dark:border-slate-700 text-sm font-mono text-stone-900 dark:text-white"
                          />
                        </label>
                        {actionKind === 'udhaar_payment' && (
                          <label className="text-xs font-medium text-stone-700 dark:text-slate-300">
                            Payment Mode
                            <select
                              value={actionMode}
                              onChange={(e) =>
                                setActionMode(e.target.value as PaymentMode)
                              }
                              className="mt-1 w-full px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-stone-300 dark:border-slate-700 text-sm text-stone-900 dark:text-white"
                            >
                              <option value="upi">UPI / QR</option>
                              <option value="cash">Cash</option>
                              <option value="card">Card</option>
                            </select>
                          </label>
                        )}
                      </div>
                      <label className="block text-xs font-medium text-stone-700 dark:text-slate-300">
                        Note
                        <input
                          type="text"
                          value={actionNote}
                          onChange={(e) => setActionNote(e.target.value)}
                          placeholder="Items taken or payment reference"
                          className="mt-1 w-full px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-stone-300 dark:border-slate-700 text-sm text-stone-900 dark:text-white"
                        />
                      </label>
                      {actionError && (
                        <p className="text-xs text-red-600 dark:text-red-400">
                          {actionError}
                        </p>
                      )}
                      <button
                        type="submit"
                        className="px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold cursor-pointer"
                      >
                        Review Balance Change
                      </button>
                    </form>
                  ) : (
                    <div className="space-y-3">
                      <p className="text-xs text-stone-700 dark:text-slate-300 leading-relaxed">
                        Confirm financial update for{' '}
                        <strong className="text-stone-900 dark:text-white">
                          {selectedCustomer.name}
                        </strong>
                        : {actionKind === 'udhaar_given' ? 'Adding' : 'Deducting'}{' '}
                        <strong className="font-mono">
                          {formatINR(Number(actionAmount))}
                        </strong>
                        . New balance will be{' '}
                        <strong className="font-mono text-stone-900 dark:text-white">
                          {formatINR(
                            Math.max(
                              0,
                              selectedCustomer.balance +
                                (actionKind === 'udhaar_given'
                                  ? Number(actionAmount)
                                  : -Number(actionAmount)),
                            ),
                          )}
                        </strong>
                        .
                      </p>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={handleActionConfirm}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" />
                          Confirm & Update Khata
                        </button>
                        <button
                          type="button"
                          onClick={() => setAwaitingConfirm(false)}
                          className="px-3 py-2 rounded-lg border border-stone-300 dark:border-slate-700 text-xs text-stone-700 dark:text-slate-300 cursor-pointer"
                        >
                          Edit Amount
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Transaction history */}
              <div>
                <h3 className="text-xs font-semibold text-stone-500 dark:text-slate-400 mb-3">
                  Account History ({customerHistory.length} records)
                </h3>
                {customerHistory.length === 0 ? (
                  <p className="text-xs text-stone-500 dark:text-slate-400 py-6 text-center">
                    No udhaar transactions recorded yet for {selectedCustomer.name}.
                  </p>
                ) : (
                  <ul className="divide-y divide-[#ECE8DF] dark:divide-[#222D3B]">
                    {customerHistory.map((tx) => (
                      <li
                        key={tx.id}
                        className="py-3 flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div
                            className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                              tx.type === 'udhaar_given'
                                ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-400'
                                : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400'
                            }`}
                          >
                            {tx.type === 'udhaar_given' ? (
                              <ArrowUpRight className="w-4 h-4" />
                            ) : (
                              <ArrowDownLeft className="w-4 h-4" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-stone-900 dark:text-slate-100 truncate">
                              {tx.description}
                            </p>
                            <p className="text-xs text-stone-500 dark:text-slate-400">
                              {tx.paymentMode.toUpperCase()} · {formatRelativeTime(tx.timestamp)}
                            </p>
                          </div>
                        </div>
                        <span
                          className={`font-mono text-sm font-semibold tabular-nums whitespace-nowrap shrink-0 ${
                            tx.type === 'udhaar_given'
                              ? 'text-amber-700 dark:text-amber-400'
                              : 'text-emerald-700 dark:text-emerald-400'
                          }`}
                        >
                          {tx.type === 'udhaar_given' ? '+' : '-'}
                          {formatINR(tx.amount)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          ) : (
            <div className="py-12 text-center text-sm text-stone-500 dark:text-slate-400">
              Select a customer to view their credit balance and history.
            </div>
          )}
        </div>
      </div>

      {/* WhatsApp / SMS Payment Reminder Modal */}
      <UdhaarReminderModal
        open={reminderModal.open}
        mode={reminderModal.mode}
        initialCustomerId={reminderModal.customerId}
        customers={customers}
        shopName={shopName}
        ownerName={ownerName}
        upiId={upiId}
        defaultLanguage={defaultLanguage}
        aiConfigured={aiConfigured}
        onClose={() => setReminderModal((prev) => ({ ...prev, open: false }))}
        onLogReminder={onLogReminder}
        onUpdateCustomerPhone={onUpdateCustomerPhone}
      />
    </div>
  );
}
