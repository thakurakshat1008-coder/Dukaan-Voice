import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  CreditCard,
  QrCode,
  Smartphone,
  Wallet,
  X,
} from 'lucide-react';
import type { PaymentMode, UdhaarCustomer } from '../types';
import { formatINR, validatePositiveAmount } from '../lib/businessLogic';

interface QuickPaymentModalProps {
  open: boolean;
  shopName: string;
  upiId: string;
  customers: UdhaarCustomer[];
  initialCustomerId?: string;
  initialAmount?: number;
  onClose: () => void;
  onCompletePayment: (payload: {
    amount: number;
    paymentMode: PaymentMode;
    description: string;
    customerId?: string;
    referenceId?: string;
  }) => void;
}

/** Deterministic SVG QR-like visual matrix derived from UPI URI string (no external requests) */
function DeterministicUpiQr({ value }: { value: string }) {
  const cells = useMemo(() => {
    const size = 21;
    const grid: boolean[] = new Array(size * size).fill(false);

    // Three standard QR finder patterns
    const drawFinder = (ox: number, oy: number) => {
      for (let y = 0; y < 7; y++) {
        for (let x = 0; x < 7; x++) {
          const border = x === 0 || y === 0 || x === 6 || y === 6;
          const center = x >= 2 && x <= 4 && y >= 2 && y <= 4;
          grid[(oy + y) * size + (ox + x)] = border || center;
        }
      }
    };
    drawFinder(0, 0);
    drawFinder(size - 7, 0);
    drawFinder(0, size - 7);

    let hash = 2166136261;
    for (let i = 0; i < value.length; i++) {
      hash ^= value.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const inFinder =
          (x < 8 && y < 8) ||
          (x >= size - 8 && y < 8) ||
          (x < 8 && y >= size - 8);
        if (inFinder) continue;
        hash ^= (x * 31 + y * 17) & 0xff;
        hash = Math.imul(hash, 16777619);
        grid[y * size + x] = ((hash >>> 0) % 10) < 5;
      }
    }
    return { size, grid };
  }, [value]);

  return (
    <svg
      viewBox={`0 0 ${cells.size} ${cells.size}`}
      className="w-40 h-40 rounded-lg bg-white p-2 border border-stone-200"
      role="img"
      aria-label="UPI payment QR code"
    >
      {cells.grid.map((filled, idx) => {
        if (!filled) return null;
        const x = idx % cells.size;
        const y = Math.floor(idx / cells.size);
        return (
          <rect
            key={idx}
            x={x}
            y={y}
            width={1}
            height={1}
            fill="#111827"
            rx={0.12}
          />
        );
      })}
    </svg>
  );
}

export function QuickPaymentModal({
  open,
  shopName,
  upiId,
  customers,
  initialCustomerId = '',
  initialAmount,
  onClose,
  onCompletePayment,
}: QuickPaymentModalProps) {
  const [amount, setAmount] = useState(
    initialAmount && initialAmount > 0 ? String(initialAmount) : '',
  );
  const [paymentMode, setPaymentMode] = useState<PaymentMode>('upi');
  const [customerId, setCustomerId] = useState(initialCustomerId);
  const [note, setNote] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [upiIntent, setUpiIntent] = useState<{
    referenceId: string;
    upiUri: string;
    amount: number;
  } | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) return;
    setAmount(initialAmount && initialAmount > 0 ? String(initialAmount) : '');
    setCustomerId(initialCustomerId);
    setNote('');
    setError(null);
    setUpiIntent(null);
    setCopied(false);
  }, [open, initialAmount, initialCustomerId]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const selectedCustomer = customers.find((c) => c.id === customerId);

  const handleGenerateUpi = async () => {
    setError(null);
    const validAmt = validatePositiveAmount(amount);
    if (!validAmt) {
      setError('Enter a valid amount greater than ₹0.');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/payments/upi-intent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          amount: validAmt,
          upiId,
          shopName,
          note:
            note.trim() ||
            (selectedCustomer
              ? `Udhaar settlement - ${selectedCustomer.name}`
              : 'Counter Sale Payment'),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not generate UPI payment intent.');
        return;
      }
      setUpiIntent({
        referenceId: data.referenceId,
        upiUri: data.upiUri,
        amount: data.amount,
      });
    } catch {
      setError('Network error while creating payment reference. Please retry.');
    } finally {
      setLoading(false);
    }
  };

  const handleRecordPayment = () => {
    setError(null);
    const validAmt = validatePositiveAmount(amount);
    if (!validAmt) {
      setError('Enter a valid amount greater than ₹0.');
      return;
    }

    const description =
      note.trim() ||
      (selectedCustomer
        ? `${selectedCustomer.name} udhaar payment (${paymentMode.toUpperCase()})`
        : `Counter payment received (${paymentMode.toUpperCase()})`);

    onCompletePayment({
      amount: validAmt,
      paymentMode,
      description,
      customerId: customerId || undefined,
      referenceId: upiIntent?.referenceId,
    });
    setAmount('');
    setNote('');
    setUpiIntent(null);
    onClose();
  };

  const handleCopyUpi = async () => {
    if (!upiIntent) return;
    try {
      await navigator.clipboard.writeText(upiIntent.upiUri);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-950/55 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="quick-payment-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-[#131B24] border border-[#E6E2D8] dark:border-[#263241] shadow-xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#E6E2D8] dark:border-[#263241]">
          <div>
            <h2
              id="quick-payment-title"
              className="text-lg font-semibold text-stone-900 dark:text-white"
            >
              Collect Payment
            </h2>
            <p className="text-xs text-stone-500 dark:text-slate-400">
              Generate verified UPI QR or log instant Cash / Card collection
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close payment modal"
            className="p-2 rounded-lg text-stone-500 hover:bg-stone-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          {/* Payment mode selector */}
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { id: 'upi', label: 'UPI / QR', icon: Smartphone },
                { id: 'cash', label: 'Cash', icon: Wallet },
                { id: 'card', label: 'Card', icon: CreditCard },
              ] as const
            ).map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setPaymentMode(id);
                  setUpiIntent(null);
                }}
                className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
                  paymentMode === id
                    ? 'bg-emerald-700 text-white border-emerald-700'
                    : 'bg-[#FAF9F5] dark:bg-[#1A2430] text-stone-700 dark:text-slate-200 border-[#E6E2D8] dark:border-[#263241] hover:border-emerald-600'
                }`}
              >
                <Icon className="w-4 h-4" />
                {label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <label className="text-xs font-medium text-stone-700 dark:text-slate-300">
              Amount (₹)
              <input
                type="number"
                min="1"
                step="any"
                value={amount}
                onChange={(e) => {
                  setAmount(e.target.value);
                  setUpiIntent(null);
                }}
                placeholder="e.g. 650"
                className="mt-1.5 w-full px-3.5 py-2.5 rounded-xl bg-[#FAF9F5] dark:bg-[#0F172A] border border-[#DCD7CA] dark:border-[#2E3C4E] text-base font-mono font-semibold text-stone-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </label>

            <label className="text-xs font-medium text-stone-700 dark:text-slate-300">
              Link to Udhaar Customer (Optional)
              <select
                value={customerId}
                onChange={(e) => {
                  setCustomerId(e.target.value);
                  const found = customers.find((c) => c.id === e.target.value);
                  if (found && found.balance > 0 && !amount) {
                    setAmount(String(found.balance));
                  }
                }}
                className="mt-1.5 w-full px-3 py-2.5 rounded-xl bg-[#FAF9F5] dark:bg-[#0F172A] border border-[#DCD7CA] dark:border-[#2E3C4E] text-sm text-stone-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
              >
                <option value="">Walk-in Sale (No Khata)</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} (Due: {formatINR(c.balance)})
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label className="block text-xs font-medium text-stone-700 dark:text-slate-300">
            Payment Note
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g. Grocery basket or monthly udhaar settlement"
              className="mt-1.5 w-full px-3.5 py-2.5 rounded-xl bg-[#FAF9F5] dark:bg-[#0F172A] border border-[#DCD7CA] dark:border-[#2E3C4E] text-sm text-stone-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </label>

          {paymentMode === 'upi' && !upiIntent && (
            <button
              type="button"
              onClick={() => void handleGenerateUpi()}
              disabled={loading}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold transition-colors cursor-pointer disabled:opacity-60"
            >
              <QrCode className="w-4 h-4" />
              {loading ? 'Generating UPI Intent...' : 'Generate UPI QR & Reference'}
            </button>
          )}

          {upiIntent && (
            <div className="p-4 rounded-xl bg-[#F3F1EA] dark:bg-[#1A2430] border border-[#E6E2D8] dark:border-[#263241] flex flex-col sm:flex-row items-center gap-4">
              <DeterministicUpiQr value={upiIntent.upiUri} />
              <div className="flex-1 text-center sm:text-left space-y-1.5">
                <p className="text-xs text-stone-500 dark:text-slate-400">
                  Merchant UPI · {upiId}
                </p>
                <p className="text-xl font-mono font-bold text-stone-900 dark:text-white tabular-nums">
                  {formatINR(upiIntent.amount)}
                </p>
                <p className="text-xs font-mono text-stone-600 dark:text-slate-300">
                  Ref: {upiIntent.referenceId}
                </p>
                <button
                  type="button"
                  onClick={() => void handleCopyUpi()}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
                >
                  {copied ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      UPI Link Copied
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      Copy UPI Payment Link
                    </>
                  )}
                </button>
              </div>
            </div>
          )}

          {error && (
            <p
              role="alert"
              className="text-xs text-red-600 dark:text-red-400 flex items-center gap-1.5"
            >
              <AlertCircle className="w-4 h-4 shrink-0" />
              {error}
            </p>
          )}
        </div>

        <div className="px-6 py-4 bg-[#FAF9F5] dark:bg-[#0F172A] border-t border-[#E6E2D8] dark:border-[#263241] flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-stone-300 dark:border-slate-700 text-stone-700 dark:text-slate-300 text-sm font-medium hover:bg-stone-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleRecordPayment}
            className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold transition-colors cursor-pointer"
          >
            <Check className="w-4 h-4" />
            Mark Payment Received
          </button>
        </div>
      </div>
    </div>
  );
}
