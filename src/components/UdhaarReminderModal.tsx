import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  Loader2,
  MessageCircle,
  MessageSquare,
  Phone,
  RotateCcw,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import type { LanguageMode, UdhaarCustomer } from '../types';
import { formatINR, formatRelativeTime } from '../lib/businessLogic';
import {
  buildPaymentReminderMessage,
  buildSmsLink,
  buildWhatsAppLink,
  getPendingReminderTargets,
  normalizeIndianPhone,
  type ReminderChannel,
  type ReminderTone,
} from '../lib/reminderTemplates';

interface UdhaarReminderModalProps {
  open: boolean;
  mode: 'single' | 'batch';
  initialCustomerId?: string;
  customers: UdhaarCustomer[];
  shopName: string;
  ownerName: string;
  upiId: string;
  defaultLanguage: LanguageMode;
  aiConfigured: boolean;
  onClose: () => void;
  onLogReminder: (payload: {
    customerId: string;
    channel: ReminderChannel;
    language: LanguageMode;
    tone: ReminderTone;
    message: string;
  }) => void;
  onUpdateCustomerPhone: (customerId: string, phone: string) => void;
}

const LANGUAGE_OPTIONS: Array<{ id: LanguageMode; label: string }> = [
  { id: 'hinglish', label: 'Hinglish' },
  { id: 'hindi', label: 'हिंदी' },
  { id: 'english', label: 'English' },
];

const TONE_OPTIONS: Array<{ id: ReminderTone; label: string; hint: string }> = [
  { id: 'polite', label: 'Polite', hint: 'Courteous regular follow-up' },
  { id: 'friendly', label: 'Friendly', hint: 'Warm neighborly nudge' },
  { id: 'urgent', label: 'Urgent', hint: 'Firm overdue request' },
];

async function copyTextSafe(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall through to textarea copy fallback
  }
  try {
    const el = document.createElement('textarea');
    el.value = text;
    el.setAttribute('readonly', '');
    el.style.position = 'fixed';
    el.style.opacity = '0';
    document.body.appendChild(el);
    el.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(el);
    return ok;
  } catch {
    return false;
  }
}

export function UdhaarReminderModal({
  open,
  mode: initialMode,
  initialCustomerId,
  customers,
  shopName,
  ownerName,
  upiId,
  defaultLanguage,
  aiConfigured,
  onClose,
  onLogReminder,
  onUpdateCustomerPhone,
}: UdhaarReminderModalProps) {
  const pendingTargets = useMemo(
    () => getPendingReminderTargets(customers),
    [customers],
  );

  const [activeTab, setActiveTab] = useState<'single' | 'batch'>(initialMode);
  const [selectedId, setSelectedId] = useState<string>(
    initialCustomerId || pendingTargets[0]?.customer.id || '',
  );
  const [language, setLanguage] = useState<LanguageMode>(defaultLanguage);
  const [tone, setTone] = useState<ReminderTone>('polite');
  const [includeUpi, setIncludeUpi] = useState<boolean>(Boolean(upiId.trim()));

  const [customMessages, setCustomMessages] = useState<Record<string, string>>({});
  const [aiPolishedIds, setAiPolishedIds] = useState<Record<string, boolean>>({});
  const [aiLoadingId, setAiLoadingId] = useState<string | null>(null);
  const [aiNotice, setAiNotice] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [sessionSentIds, setSessionSentIds] = useState<Record<string, ReminderChannel>>({});

  // Inline phone editor when customer lacks a valid 10-digit Indian phone
  const [editingPhoneFor, setEditingPhoneFor] = useState<string | null>(null);
  const [phoneInput, setPhoneInput] = useState('');
  const [phoneError, setPhoneError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setActiveTab(initialMode);
    if (initialCustomerId) {
      setSelectedId(initialCustomerId);
    } else if (pendingTargets[0]) {
      setSelectedId(pendingTargets[0].customer.id);
    }
    setLanguage(defaultLanguage);
    setAiNotice(null);
    setEditingPhoneFor(null);
    setPhoneError(null);
  }, [open, initialMode, initialCustomerId, defaultLanguage, pendingTargets]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const handleControlChange = (updater: () => void) => {
    updater();
    setCustomMessages({});
    setAiPolishedIds({});
    setAiNotice(null);
  };

  if (!open) return null;

  const activeTarget =
    pendingTargets.find((t) => t.customer.id === selectedId) ??
    pendingTargets[0] ??
    null;

  const getMessageForTarget = (customer: UdhaarCustomer): string => {
    if (customMessages[customer.id] !== undefined) {
      return customMessages[customer.id];
    }
    return buildPaymentReminderMessage({
      customerName: customer.name,
      amount: customer.balance,
      shopName,
      ownerName,
      upiId,
      includeUpi,
      language,
      tone,
    });
  };

  const handleCopy = async (customer: UdhaarCustomer, message: string) => {
    const ok = await copyTextSafe(message);
    if (ok) {
      setCopiedId(customer.id);
      setSessionSentIds((prev) => ({ ...prev, [customer.id]: 'copy' }));
      onLogReminder({
        customerId: customer.id,
        channel: 'copy',
        language,
        tone,
        message,
      });
      window.setTimeout(() => {
        setCopiedId((cur) => (cur === customer.id ? null : cur));
      }, 2000);
    }
  };

  const handleChannelLaunch = (
    customer: UdhaarCustomer,
    channel: 'whatsapp' | 'sms',
    message: string,
  ) => {
    setSessionSentIds((prev) => ({ ...prev, [customer.id]: channel }));
    onLogReminder({
      customerId: customer.id,
      channel,
      language,
      tone,
      message,
    });
  };

  const handleAiPersonalize = async (
    customer: UdhaarCustomer,
    daysPending: number,
  ) => {
    setAiLoadingId(customer.id);
    setAiNotice(null);
    try {
      const res = await fetch('/api/ai/reminder', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerName: customer.name,
          amount: customer.balance,
          shopName,
          upiId,
          includeUpi,
          language,
          tone,
          daysPending,
        }),
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        setAiNotice(
          errData?.code === 'AI_UNAVAILABLE'
            ? 'AI key not configured — using verified smart template instead.'
            : 'AI service busy — using verified smart template instead.',
        );
        return;
      }
      const data = (await res.json()) as { message?: string; aiPowered?: boolean };
      if (data.message && data.message.trim()) {
        setCustomMessages((prev) => ({
          ...prev,
          [customer.id]: data.message!.trim(),
        }));
        setAiPolishedIds((prev) => ({ ...prev, [customer.id]: true }));
      }
    } catch {
      setAiNotice('Offline — using verified smart template instead.');
    } finally {
      setAiLoadingId(null);
    }
  };

  const handleSavePhone = (customerId: string) => {
    setPhoneError(null);
    const normalized = normalizeIndianPhone(phoneInput);
    if (!normalized) {
      setPhoneError('Enter a valid 10-digit Indian mobile number (e.g. 9876543210).');
      return;
    }
    const formatted = `+91 ${normalized.slice(2, 7)} ${normalized.slice(7)}`;
    onUpdateCustomerPhone(customerId, formatted);
    setEditingPhoneFor(null);
    setPhoneInput('');
  };

  const handleCopyAllBatch = async () => {
    const combined = pendingTargets
      .map(
        (t, idx) =>
          `${idx + 1}. ${t.customer.name} (${t.customer.phone}) — ${formatINR(t.customer.balance)}\n${getMessageForTarget(t.customer)}`,
      )
      .join('\n\n---\n\n');
    const ok = await copyTextSafe(combined);
    if (ok) {
      setCopiedId('__all__');
      window.setTimeout(() => {
        setCopiedId((cur) => (cur === '__all__' ? null : cur));
      }, 2200);
    }
  };

  const remindedInSessionCount = Object.keys(sessionSentIds).length;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="udhaar-reminder-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-950/50 backdrop-blur-xs"
    >
      <div className="w-full max-w-4xl max-h-[90vh] rounded-2xl bg-white dark:bg-[#131B24] border border-[#E6E2D8] dark:border-[#263241] shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 sm:px-6 py-4 border-b border-[#E6E2D8] dark:border-[#263241] flex items-center justify-between gap-4">
          <div className="min-w-0">
            <h2
              id="udhaar-reminder-title"
              className="text-lg font-bold text-stone-900 dark:text-white truncate"
            >
              Payment Reminder Templates (WhatsApp & SMS)
            </h2>
            <p className="text-xs text-stone-500 dark:text-slate-400 mt-0.5">
              {pendingTargets.length} pending customer{pendingTargets.length === 1 ? '' : 's'} · Ready-to-send templates with exact khata dues & UPI ID
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close payment reminders"
            className="p-2 rounded-lg text-stone-500 hover:text-stone-900 dark:hover:text-white hover:bg-stone-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mode Tabs & Template Controls */}
        <div className="px-5 sm:px-6 py-3.5 bg-[#FAF9F5] dark:bg-[#0F172A] border-b border-[#E6E2D8] dark:border-[#263241] space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex rounded-xl bg-white dark:bg-[#131B24] border border-[#DCD7CA] dark:border-[#2E3C4E] p-1">
              <button
                type="button"
                onClick={() => setActiveTab('single')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  activeTab === 'single'
                    ? 'bg-emerald-700 text-white'
                    : 'text-stone-600 dark:text-slate-300 hover:text-stone-900 dark:hover:text-white'
                }`}
              >
                Single Composer
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('batch')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  activeTab === 'batch'
                    ? 'bg-emerald-700 text-white'
                    : 'text-stone-600 dark:text-slate-300 hover:text-stone-900 dark:hover:text-white'
                }`}
              >
                <Users className="w-3.5 h-3.5" />
                Pending Queue ({pendingTargets.length})
              </button>
            </div>

            <div className="text-xs font-medium text-stone-600 dark:text-slate-300">
              Reminded this session:{' '}
              <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400">
                {remindedInSessionCount} / {pendingTargets.length}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-2.5">
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-medium text-stone-500 dark:text-slate-400">
                Language:
              </span>
              <div className="inline-flex rounded-lg bg-white dark:bg-[#131B24] border border-[#DCD7CA] dark:border-[#2E3C4E] p-0.5">
                {LANGUAGE_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => handleControlChange(() => setLanguage(opt.id))}
                    className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                      language === opt.id
                        ? 'bg-stone-900 dark:bg-white text-white dark:text-stone-900 font-semibold'
                        : 'text-stone-600 dark:text-slate-300 hover:text-stone-900 dark:hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <span className="text-xs font-medium text-stone-500 dark:text-slate-400">
                Tone:
              </span>
              <div className="inline-flex rounded-lg bg-white dark:bg-[#131B24] border border-[#DCD7CA] dark:border-[#2E3C4E] p-0.5">
                {TONE_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    title={opt.hint}
                    onClick={() => handleControlChange(() => setTone(opt.id))}
                    className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                      tone === opt.id
                        ? 'bg-blue-700 text-white font-semibold'
                        : 'text-stone-600 dark:text-slate-300 hover:text-stone-900 dark:hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <label className="inline-flex items-center gap-2 text-xs font-medium text-stone-700 dark:text-slate-300 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={includeUpi}
                onChange={(e) =>
                  handleControlChange(() => setIncludeUpi(e.target.checked))
                }
                disabled={!upiId.trim()}
                className="w-4 h-4 rounded border-stone-300 text-emerald-700 focus:ring-emerald-600"
              />
              Include UPI ID ({upiId.trim() || 'Not set'})
            </label>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6">
          {pendingTargets.length === 0 ? (
            <div className="py-12 text-center space-y-2">
              <p className="text-base font-semibold text-stone-900 dark:text-white">
                All Udhaar accounts are settled
              </p>
              <p className="text-xs text-stone-500 dark:text-slate-400">
                No customers currently have a pending credit balance to remind.
              </p>
            </div>
          ) : activeTab === 'single' && activeTarget ? (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* Left selector column */}
              <div className="lg:col-span-4 space-y-2">
                <p className="text-xs font-semibold text-stone-500 dark:text-slate-400">
                  Pending Customers ({pendingTargets.length})
                </p>
                <ul className="divide-y divide-[#ECE8DF] dark:divide-[#222D3B] rounded-xl border border-[#E6E2D8] dark:border-[#263241] overflow-hidden">
                  {pendingTargets.map((target) => {
                    const isSelected = target.customer.id === activeTarget.customer.id;
                    const sentChannel = sessionSentIds[target.customer.id];
                    return (
                      <li key={target.customer.id}>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedId(target.customer.id);
                            setAiNotice(null);
                            setEditingPhoneFor(null);
                          }}
                          className={`w-full text-left px-3.5 py-3 flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                            isSelected
                              ? 'bg-emerald-50/80 dark:bg-emerald-950/40'
                              : 'bg-white dark:bg-[#131B24] hover:bg-[#FAF9F5] dark:hover:bg-[#1A2430]'
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-stone-900 dark:text-white truncate">
                              {target.customer.name}
                            </p>
                            <p className="text-[11px] text-stone-500 dark:text-slate-400 truncate">
                              {sentChannel
                                ? `Sent via ${sentChannel.toUpperCase()}`
                                : target.daysSinceActivity > 0
                                  ? `${target.daysSinceActivity}d since last entry`
                                  : 'Active today'}
                            </p>
                          </div>
                          <span className="font-mono text-xs font-bold text-amber-700 dark:text-amber-400 tabular-nums shrink-0">
                            {formatINR(target.customer.balance)}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>

              {/* Right message composer */}
              {(() => {
                const { customer, daysSinceActivity, normalizedPhone } = activeTarget;
                const message = getMessageForTarget(customer);
                const whatsappUrl = buildWhatsAppLink(customer.phone, message);
                const smsUrl = buildSmsLink(customer.phone, message);
                const charCount = message.length;
                const smsSegments = Math.max(
                  1,
                  Math.ceil(charCount / (language === 'hindi' ? 70 : 160)),
                );
                const isCustom = customMessages[customer.id] !== undefined;
                const isAiPolished = Boolean(aiPolishedIds[customer.id]);
                const isAiLoading = aiLoadingId === customer.id;

                return (
                  <div className="lg:col-span-8 space-y-4">
                    <div className="p-4 rounded-xl bg-[#FAF9F5] dark:bg-[#0F172A] border border-[#E6E2D8] dark:border-[#263241] flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h3 className="text-base font-bold text-stone-900 dark:text-white">
                          {customer.name}
                        </h3>
                        <p className="text-xs text-stone-500 dark:text-slate-400 mt-0.5 flex items-center gap-1.5 flex-wrap">
                          <Phone className="w-3.5 h-3.5" />
                          <span>{customer.phone}</span>
                          {customer.lastReminderSentAt && (
                            <span>
                              · Last reminded {formatRelativeTime(customer.lastReminderSentAt)}
                            </span>
                          )}
                        </p>
                      </div>
                      <div className="text-right">
                        <span className="text-[11px] text-stone-500 dark:text-slate-400 block">
                          Pending Balance
                        </span>
                        <span className="font-mono text-xl font-bold text-amber-700 dark:text-amber-400 tabular-nums">
                          {formatINR(customer.balance)}
                        </span>
                      </div>
                    </div>

                    {!normalizedPhone && (
                      <div className="p-3.5 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/60 space-y-2.5">
                        <div className="flex items-start justify-between gap-3">
                          <p className="text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2">
                            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                            <span>
                              Add a valid 10-digit Indian mobile number to unlock direct WhatsApp & SMS links.
                            </span>
                          </p>
                          {editingPhoneFor !== customer.id && (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingPhoneFor(customer.id);
                                setPhoneInput(
                                  customer.phone === 'Not added' ? '' : customer.phone,
                                );
                                setPhoneError(null);
                              }}
                              className="text-xs font-semibold text-amber-900 dark:text-amber-200 underline whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              Add Phone
                            </button>
                          )}
                        </div>
                        {editingPhoneFor === customer.id && (
                          <div className="space-y-2">
                            <div className="flex items-center gap-2">
                              <input
                                type="tel"
                                value={phoneInput}
                                onChange={(e) => setPhoneInput(e.target.value)}
                                placeholder="e.g. 9876543210"
                                aria-label={`Mobile number for ${customer.name}`}
                                className="flex-1 px-3 py-1.5 rounded-lg bg-white dark:bg-[#131B24] border border-amber-300 dark:border-amber-800 text-xs text-stone-900 dark:text-white"
                              />
                              <button
                                type="button"
                                onClick={() => handleSavePhone(customer.id)}
                                className="px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer"
                              >
                                Save
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingPhoneFor(null)}
                                className="px-2.5 py-1.5 rounded-lg text-xs text-stone-600 dark:text-slate-300 cursor-pointer"
                              >
                                Cancel
                              </button>
                            </div>
                            {phoneError && (
                              <p className="text-xs text-red-600 dark:text-red-400">
                                {phoneError}
                              </p>
                            )}
                          </div>
                        )}
                      </div>
                    )}

                    {/* Message Editor */}
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <label
                          htmlFor="reminder-message-editor"
                          className="text-xs font-semibold text-stone-700 dark:text-slate-200"
                        >
                          Message Preview (Editable)
                          {isAiPolished && (
                            <span className="ml-2 font-normal text-blue-700 dark:text-blue-400">
                              · Personalized with Gemini AI
                            </span>
                          )}
                        </label>
                        <div className="flex items-center gap-2">
                          {isCustom && (
                            <button
                              type="button"
                              onClick={() => {
                                setCustomMessages((prev) => {
                                  const next = { ...prev };
                                  delete next[customer.id];
                                  return next;
                                });
                                setAiPolishedIds((prev) => ({
                                  ...prev,
                                  [customer.id]: false,
                                }));
                              }}
                              className="inline-flex items-center gap-1 text-xs font-medium text-stone-500 hover:text-stone-900 dark:hover:text-white cursor-pointer"
                            >
                              <RotateCcw className="w-3 h-3" />
                              Reset template
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={isAiLoading}
                            onClick={() =>
                              handleAiPersonalize(customer, daysSinceActivity)
                            }
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-blue-200 dark:border-blue-900/70 bg-blue-50/70 dark:bg-blue-950/40 text-blue-800 dark:text-blue-300 text-xs font-semibold hover:bg-blue-100 dark:hover:bg-blue-950/70 disabled:opacity-60 transition-colors cursor-pointer"
                          >
                            {isAiLoading ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Sparkles className="w-3.5 h-3.5" />
                            )}
                            {aiConfigured ? 'AI Personalize' : 'Smart Rewrite'}
                          </button>
                        </div>
                      </div>

                      <textarea
                        id="reminder-message-editor"
                        rows={5}
                        value={message}
                        onChange={(e) => {
                          setCustomMessages((prev) => ({
                            ...prev,
                            [customer.id]: e.target.value,
                          }));
                          setAiPolishedIds((prev) => ({
                            ...prev,
                            [customer.id]: false,
                          }));
                        }}
                        className="w-full p-3.5 rounded-xl bg-[#FAF9F5] dark:bg-[#0F172A] border border-[#DCD7CA] dark:border-[#2E3C4E] text-sm text-stone-900 dark:text-slate-100 leading-relaxed focus:outline-none focus:ring-2 focus:ring-emerald-600"
                      />

                      <div className="flex items-center justify-between text-[11px] text-stone-500 dark:text-slate-400">
                        <span>
                          {charCount} characters · {smsSegments} SMS segment
                          {smsSegments > 1 ? 's' : ''}
                        </span>
                        {aiNotice && (
                          <span className="text-amber-700 dark:text-amber-400">
                            {aiNotice}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Action Buttons: Direct WhatsApp, SMS & Copy */}
                    <div className="flex flex-wrap items-center gap-2.5 pt-1">
                      {whatsappUrl ? (
                        <a
                          href={whatsappUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() =>
                            handleChannelLaunch(customer, 'whatsapp', message)
                          }
                          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
                        >
                          <MessageCircle className="w-4 h-4" />
                          Send via WhatsApp
                        </a>
                      ) : (
                        <button
                          type="button"
                          disabled
                          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-stone-200 dark:bg-slate-800 text-stone-500 dark:text-slate-500 text-xs font-semibold cursor-not-allowed whitespace-nowrap shrink-0"
                        >
                          <MessageCircle className="w-4 h-4" />
                          Send via WhatsApp
                        </button>
                      )}

                      {smsUrl ? (
                        <a
                          href={smsUrl}
                          onClick={() =>
                            handleChannelLaunch(customer, 'sms', message)
                          }
                          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
                        >
                          <MessageSquare className="w-4 h-4" />
                          Send via SMS
                        </a>
                      ) : (
                        <button
                          type="button"
                          disabled
                          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-stone-200 dark:bg-slate-800 text-stone-500 dark:text-slate-500 text-xs font-semibold cursor-not-allowed whitespace-nowrap shrink-0"
                        >
                          <MessageSquare className="w-4 h-4" />
                          Send via SMS
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => handleCopy(customer, message)}
                        className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-[#DCD7CA] dark:border-[#2E3C4E] bg-white dark:bg-[#0F172A] hover:bg-[#FAF9F5] dark:hover:bg-[#1A2430] text-stone-800 dark:text-slate-100 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        {copiedId === customer.id ? (
                          <>
                            <Check className="w-4 h-4 text-emerald-600" />
                            Copied & Logged
                          </>
                        ) : (
                          <>
                            <Copy className="w-4 h-4" />
                            Copy Message
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                );
              })()}
            </div>
          ) : (
            /* Pending Queue Mode */
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-stone-600 dark:text-slate-400">
                  Pre-filled payment reminder templates for every pending khata customer. Tap WhatsApp, SMS, or Copy to send directly.
                </p>
                <button
                  type="button"
                  onClick={handleCopyAllBatch}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#DCD7CA] dark:border-[#2E3C4E] bg-[#FAF9F5] dark:bg-[#0F172A] hover:bg-stone-100 dark:hover:bg-slate-800 text-xs font-semibold text-stone-800 dark:text-slate-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {copiedId === '__all__' ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                      Copied All {pendingTargets.length}
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      Copy All Templates
                    </>
                  )}
                </button>
              </div>

              <ul className="space-y-3">
                {pendingTargets.map(({ customer, daysSinceActivity }) => {
                  const message = getMessageForTarget(customer);
                  const whatsappUrl = buildWhatsAppLink(customer.phone, message);
                  const smsUrl = buildSmsLink(customer.phone, message);
                  const sentChannel = sessionSentIds[customer.id];

                  return (
                    <li
                      key={customer.id}
                      className="rounded-xl bg-[#FAF9F5] dark:bg-[#0F172A] border border-[#E6E2D8] dark:border-[#263241] p-4 space-y-3"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <h3 className="text-sm font-bold text-stone-900 dark:text-white">
                              {customer.name}
                            </h3>
                            <span className="font-mono text-sm font-bold text-amber-700 dark:text-amber-400 tabular-nums">
                              {formatINR(customer.balance)}
                            </span>
                            {sentChannel && (
                              <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                                · Sent via {sentChannel.toUpperCase()}
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-stone-500 dark:text-slate-400 mt-0.5">
                            {customer.phone} ·{' '}
                            {daysSinceActivity > 0
                              ? `${daysSinceActivity} day${daysSinceActivity > 1 ? 's' : ''} pending`
                              : 'Updated today'}
                            {customer.lastReminderSentAt &&
                              ` · Last reminded ${formatRelativeTime(customer.lastReminderSentAt)}`}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedId(customer.id);
                              setActiveTab('single');
                            }}
                            className="px-2.5 py-1.5 rounded-lg text-xs font-medium text-stone-600 dark:text-slate-300 hover:bg-stone-200/70 dark:hover:bg-slate-800 cursor-pointer"
                          >
                            Edit
                          </button>
                          {whatsappUrl && (
                            <a
                              href={whatsappUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={() =>
                                handleChannelLaunch(customer, 'whatsapp', message)
                              }
                              aria-label={`Send WhatsApp reminder to ${customer.name}`}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold"
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                              WhatsApp
                            </a>
                          )}
                          {smsUrl && (
                            <a
                              href={smsUrl}
                              onClick={() =>
                                handleChannelLaunch(customer, 'sms', message)
                              }
                              aria-label={`Send SMS reminder to ${customer.name}`}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold"
                            >
                              <MessageSquare className="w-3.5 h-3.5" />
                              SMS
                            </a>
                          )}
                          <button
                            type="button"
                            onClick={() => handleCopy(customer, message)}
                            aria-label={`Copy reminder for ${customer.name}`}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#DCD7CA] dark:border-[#2E3C4E] bg-white dark:bg-[#131B24] text-xs font-semibold text-stone-800 dark:text-slate-100 hover:bg-stone-50 dark:hover:bg-slate-800 cursor-pointer"
                          >
                            {copiedId === customer.id ? (
                              <>
                                <Check className="w-3.5 h-3.5 text-emerald-600" />
                                Copied
                              </>
                            ) : (
                              <>
                                <Copy className="w-3.5 h-3.5" />
                                Copy
                              </>
                            )}
                          </button>
                        </div>
                      </div>

                      <p className="text-xs text-stone-700 dark:text-slate-300 whitespace-pre-line bg-white dark:bg-[#131B24] border border-[#ECE8DF] dark:border-[#222D3B] rounded-lg px-3.5 py-2.5 leading-relaxed">
                        {message}
                      </p>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
