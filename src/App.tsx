import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  BookOpen,
  Home,
  IndianRupee,
  Mic,
  Moon,
  Package,
  Plus,
  QrCode,
  Settings as SettingsIcon,
  Sun,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import type {
  ActivityEvent,
  ChatMessage,
  InterpretResponse,
  LanguageMode,
  NavSection,
  OrbState,
  PaymentMode,
  PendingActionDraft,
  ShopSettings,
  ShopState,
  StorageStatus,
  Transaction,
} from './types';
import {
  computeBusinessSummary,
  findMatchingCustomer,
  findMatchingInventoryItem,
  formatINR,
  interpretCommandLocally,
} from './lib/businessLogic';
import type { ReminderChannel, ReminderTone } from './lib/reminderTemplates';
import { loadShopState, resetShopState, saveShopState } from './lib/storage';
import { AnimatedNumber, WordReveal } from './components/WordReveal';
import { VoiceAssistantPanel } from './components/VoiceAssistantPanel';
import { RecentActivityList } from './components/RecentActivityList';
import { SalesView } from './components/SalesView';
import { UdhaarView } from './components/UdhaarView';
import { InventoryView } from './components/InventoryView';
import { SettingsView } from './components/SettingsView';
import { QuickPaymentModal } from './components/QuickPaymentModal';
import { OnboardingModal } from './components/OnboardingModal';
import { DukaanVoiceBrand } from './components/DukaanVoiceLogo';

const AnalyticsView = lazy(() =>
  import('./components/AnalyticsView').then((m) => ({
    default: m.AnalyticsView,
  })),
);

function makeId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function speakAloud(
  text: string,
  language: LanguageMode,
  onStart: () => void,
  onEnd: () => void,
) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = language === 'english' ? 'en-IN' : 'hi-IN';
    utterance.rate = 1.02;
    utterance.onstart = onStart;
    utterance.onend = onEnd;
    utterance.onerror = onEnd;
    window.speechSynthesis.speak(utterance);
  } catch {
    onEnd();
  }
}

const NAV_ITEMS: Array<{
  id: NavSection;
  label: string;
  mobileLabel: string;
  icon: typeof Home;
}> = [
  { id: 'home', label: 'Home', mobileLabel: 'Home', icon: Home },
  { id: 'voice', label: 'Voice Assistant', mobileLabel: 'Voice', icon: Mic },
  { id: 'sales', label: 'Sales & Billing', mobileLabel: 'Sales', icon: IndianRupee },
  { id: 'udhaar', label: 'Udhaar Khata', mobileLabel: 'Udhaar', icon: BookOpen },
  { id: 'inventory', label: 'Inventory', mobileLabel: 'Stock', icon: Package },
  { id: 'analytics', label: 'Analytics', mobileLabel: 'Charts', icon: BarChart3 },
  { id: 'settings', label: 'Settings', mobileLabel: 'Setup', icon: SettingsIcon },
];

export default function App() {
  const prefersReducedMotion = useReducedMotion();

  const [shopState, setShopState] = useState<ShopState>(() => {
    const loaded = loadShopState();
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      return {
        ...loaded,
        settings: { ...loaded.settings, onboardingCompleted: true },
      };
    }
    return loaded;
  });

  const [activeNav, setActiveNav] = useState<NavSection>('home');
  const [orbState, setOrbState] = useState<OrbState>('idle');
  const [paymentModalOpen, setPaymentModalOpen] = useState(false);
  const [paymentModalCustomerId, setPaymentModalCustomerId] = useState<string>('');
  const [paymentModalAmount, setPaymentModalAmount] = useState<number | undefined>(
    undefined,
  );
  const [storageStatus, setStorageStatus] = useState<StorageStatus>({
    mode: 'local_demo',
    label: 'Local Demo Mode (Browser Storage)',
    aiConfigured: false,
  });

  const [messages, setMessages] = useState<ChatMessage[]>(() => [
    {
      id: 'welcome-msg',
      role: 'assistant',
      text: 'Namaste! Main DukaanVoice AI hoon. Aap bolkar ya type karke sales, udhaar, aur stock manage kar sakte hain — jaise "Aaj 1500 rupaye ki sales hui" ya "Meri aaj kitni sales hui?"',
      timestamp: new Date().toISOString(),
    },
  ]);

  const summary = useMemo(() => computeBusinessSummary(shopState), [shopState]);

  // Persist shopState to browser storage on every change
  useEffect(() => {
    saveShopState(shopState);
  }, [shopState]);

  // Sync light/dark class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (shopState.settings.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [shopState.settings.theme]);

  // Fetch server status (Gemini AI readiness + storage mode)
  useEffect(() => {
    let active = true;
    fetch('/api/status')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data) {
          setStorageStatus({
            mode: data.mode === 'supabase' ? 'supabase' : 'local_demo',
            label:
              typeof data.label === 'string'
                ? data.label
                : 'Local Demo Mode (Browser Storage)',
            aiConfigured: Boolean(data.aiConfigured),
          });
        }
      })
      .catch(() => {
        // Keep transparent Local Demo Mode default
      });
    return () => {
      active = false;
    };
  }, []);

  const updateSettings = useCallback((updates: Partial<ShopSettings>) => {
    setShopState((prev) => ({
      ...prev,
      settings: { ...prev.settings, ...updates },
    }));
  }, []);

  const appendActivity = (
    prev: ActivityEvent[],
    event: Omit<ActivityEvent, 'id' | 'timestamp'>,
  ): ActivityEvent[] => [
    {
      id: makeId('act'),
      timestamp: new Date().toISOString(),
      ...event,
    },
    ...prev.slice(0, 79),
  ];

  // Record a manual sale or expense
  const handleAddTransaction = useCallback(
    (payload: {
      type: 'sale' | 'expense';
      amount: number;
      description: string;
      paymentMode: PaymentMode;
      source?: Transaction['source'];
      referenceId?: string;
    }) => {
      const nowIso = new Date().toISOString();
      const newTx: Transaction = {
        id: makeId('tx'),
        type: payload.type,
        amount: payload.amount,
        description: payload.description,
        paymentMode: payload.paymentMode,
        timestamp: nowIso,
        source: payload.source ?? 'manual',
        referenceId: payload.referenceId,
      };
      setShopState((prev) => ({
        ...prev,
        transactions: [newTx, ...prev.transactions],
        activities: appendActivity(prev.activities, {
          kind: payload.type,
          title: payload.description,
          subtitle: `${payload.paymentMode.toUpperCase()} · ${
            payload.source === 'voice'
              ? 'Voice Entry'
              : payload.source === 'upi_terminal'
                ? 'UPI Collection'
                : 'Manual Entry'
          }`,
          amount: payload.amount,
        }),
      }));
    },
    [],
  );

  const handleUpdateTransaction = useCallback(
    (
      id: string,
      updates: { amount: number; description: string; paymentMode: PaymentMode },
    ) => {
      setShopState((prev) => ({
        ...prev,
        transactions: prev.transactions.map((tx) =>
          tx.id === id ? { ...tx, ...updates } : tx,
        ),
      }));
    },
    [],
  );

  const handleDeleteTransaction = useCallback((id: string) => {
    setShopState((prev) => ({
      ...prev,
      transactions: prev.transactions.filter((tx) => tx.id !== id),
    }));
  }, []);

  const handleAddCustomer = useCallback(
    (payload: { name: string; phone: string; note: string }) => {
      const nowIso = new Date().toISOString();
      setShopState((prev) => ({
        ...prev,
        customers: [
          {
            id: makeId('cust'),
            name: payload.name,
            phone: payload.phone,
            balance: 0,
            lastActivity: nowIso,
            note: payload.note || undefined,
          },
          ...prev.customers,
        ],
      }));
    },
    [],
  );

  const handleRecordUdhaarChange = useCallback(
    (payload: {
      customerId?: string;
      customerName?: string;
      kind: 'udhaar_given' | 'udhaar_payment';
      amount: number;
      paymentMode: PaymentMode;
      description: string;
      source?: Transaction['source'];
      referenceId?: string;
    }) => {
      const nowIso = new Date().toISOString();
      setShopState((prev) => {
        let target = payload.customerId
          ? prev.customers.find((c) => c.id === payload.customerId)
          : payload.customerName
            ? findMatchingCustomer(prev.customers, payload.customerName)
            : undefined;

        let nextCustomers = [...prev.customers];
        if (!target) {
          const created = {
            id: makeId('cust'),
            name: payload.customerName?.trim() || 'Walk-in Customer',
            phone: 'Not added',
            balance:
              payload.kind === 'udhaar_given' ? payload.amount : 0,
            lastActivity: nowIso,
            note: 'Added via voice/payment entry',
          };
          target = created;
          nextCustomers = [created, ...nextCustomers];
        } else {
          const targetId = target.id;
          nextCustomers = nextCustomers.map((c) => {
            if (c.id !== targetId) return c;
            const updatedBalance =
              payload.kind === 'udhaar_given'
                ? c.balance + payload.amount
                : Math.max(0, c.balance - payload.amount);
            return {
              ...c,
              balance: updatedBalance,
              lastActivity: nowIso,
            };
          });
        }

        const tx: Transaction = {
          id: makeId('tx'),
          type: payload.kind,
          amount: payload.amount,
          description: payload.description,
          customerId: target.id,
          customerName: target.name,
          paymentMode:
            payload.kind === 'udhaar_given' ? 'udhaar' : payload.paymentMode,
          timestamp: nowIso,
          source: payload.source ?? 'manual',
          referenceId: payload.referenceId,
        };

        return {
          ...prev,
          customers: nextCustomers,
          transactions: [tx, ...prev.transactions],
          activities: appendActivity(prev.activities, {
            kind: payload.kind,
            title:
              payload.kind === 'udhaar_given'
                ? `Udhaar added for ${target.name}`
                : `Udhaar payment from ${target.name}`,
            subtitle: `${tx.paymentMode.toUpperCase()} · ${payload.description}`,
            amount: payload.amount,
          }),
        };
      });
    },
    [],
  );

  const handleLogReminder = useCallback(
    (payload: {
      customerId: string;
      channel: ReminderChannel;
      language: LanguageMode;
      tone: ReminderTone;
      message: string;
    }) => {
      const nowIso = new Date().toISOString();
      setShopState((prev) => {
        const target = prev.customers.find((c) => c.id === payload.customerId);
        if (!target) return prev;
        const channelLabel =
          payload.channel === 'whatsapp'
            ? 'WhatsApp'
            : payload.channel === 'sms'
              ? 'SMS'
              : 'Copied Template';
        return {
          ...prev,
          customers: prev.customers.map((c) =>
            c.id === payload.customerId
              ? {
                  ...c,
                  lastReminderSentAt: nowIso,
                  lastReminderChannel: payload.channel,
                }
              : c,
          ),
          activities: appendActivity(prev.activities, {
            kind: 'reminder',
            title: `Payment reminder sent to ${target.name}`,
            subtitle: `${channelLabel} · ${payload.tone} (${payload.language})`,
            amount: target.balance,
          }),
        };
      });
    },
    [],
  );

  const handleClearChat = useCallback(() => {
    setMessages([
      {
        id: makeId('welcome'),
        role: 'assistant',
        text: 'Conversation cleared. Bolkar ya type karke apna agla command dein — jaise "Aaj 1500 rupaye ki sales hui" ya "Meri aaj kitni sales hui?"',
        timestamp: new Date().toISOString(),
      },
    ]);
  }, []);

  const handleUpdateCustomerPhone = useCallback(
    (customerId: string, phone: string) => {
      setShopState((prev) => ({
        ...prev,
        customers: prev.customers.map((c) =>
          c.id === customerId ? { ...c, phone } : c,
        ),
      }));
    },
    [],
  );

  const handleAdjustStock = useCallback((id: string, delta: number) => {
    const nowIso = new Date().toISOString();
    setShopState((prev) => {
      const target = prev.inventory.find((i) => i.id === id);
      if (!target) return prev;
      const nextQty = Math.max(0, target.quantity + delta);
      return {
        ...prev,
        inventory: prev.inventory.map((item) =>
          item.id === id
            ? { ...item, quantity: nextQty, updatedAt: nowIso }
            : item,
        ),
        activities: appendActivity(prev.activities, {
          kind: 'inventory',
          title: `${delta > 0 ? 'Restocked' : 'Reduced'} ${target.name}`,
          subtitle: `${delta > 0 ? '+' : ''}${delta} ${target.unit} · Now ${nextQty} ${target.unit}`,
        }),
      };
    });
  }, []);

  const handleAddProduct = useCallback(
    (payload: {
      name: string;
      category: string;
      quantity: number;
      unit: string;
      price: number;
      lowStockThreshold: number;
    }) => {
      const nowIso = new Date().toISOString();
      setShopState((prev) => ({
        ...prev,
        inventory: [
          {
            id: makeId('inv'),
            ...payload,
            updatedAt: nowIso,
          },
          ...prev.inventory,
        ],
        activities: appendActivity(prev.activities, {
          kind: 'inventory',
          title: `Added product: ${payload.name}`,
          subtitle: `${payload.quantity} ${payload.unit} @ ${formatINR(payload.price)}`,
        }),
      }));
    },
    [],
  );

  const handleDeleteProduct = useCallback((id: string) => {
    setShopState((prev) => ({
      ...prev,
      inventory: prev.inventory.filter((i) => i.id !== id),
    }));
  }, []);

  // Voice / Text AI Interpretation Pipeline
  const handleSendCommand = useCallback(
    async (rawText: string) => {
      const text = rawText.trim();
      if (!text) return;

      const userMsg: ChatMessage = {
        id: makeId('msg-u'),
        role: 'user',
        text,
        timestamp: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, userMsg]);
      setOrbState('processing');

      let result: InterpretResponse;

      try {
        const currentSummary = computeBusinessSummary(shopState);
        const response = await fetch('/api/ai/interpret', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            transcript: text,
            language: shopState.settings.language,
            snapshot: {
              shopName: shopState.settings.shopName,
              ...currentSummary,
              customers: shopState.customers.map((c) => ({
                name: c.name,
                balance: c.balance,
              })),
              inventory: shopState.inventory.map((i) => ({
                name: i.name,
                quantity: i.quantity,
                unit: i.unit,
                price: i.price,
                lowStockThreshold: i.lowStockThreshold,
              })),
              recentTransactions: shopState.transactions.slice(0, 12),
            },
          }),
        });

        if (response.ok) {
          result = (await response.json()) as InterpretResponse;
        } else {
          // Transparent local deterministic fallback when AI key missing or upstream unavailable
          const errPayload = await response.json().catch(() => ({}));
          const reason =
            errPayload?.code === 'AI_UNAVAILABLE'
              ? 'Local Parser (AI Key Not Set)'
              : 'Local Parser (AI Fallback)';
          result = interpretCommandLocally(
            text,
            shopState,
            shopState.settings.language,
            new Date(),
            reason,
          );
        }
      } catch {
        result = interpretCommandLocally(
          text,
          shopState,
          shopState.settings.language,
          new Date(),
          'Local Parser (Offline)',
        );
      }

      let draft: PendingActionDraft | undefined;
      if (
        result.requiresConfirmation &&
        result.intent !== 'business_query' &&
        result.intent !== 'unknown'
      ) {
        draft = {
          id: makeId('draft'),
          intent: result.intent,
          originalTranscript: text,
          amount: result.amount,
          description: result.description || text,
          customerName: result.customerName,
          paymentMode: result.paymentMode || 'cash',
          productName: result.productName,
          quantityDelta: result.quantityDelta,
          unit: result.unit || 'units',
          timestamp: new Date().toISOString(),
          status: 'pending',
        };
      }

      const assistantMsg: ChatMessage = {
        id: makeId('msg-a'),
        role: 'assistant',
        text: result.replyText,
        timestamp: new Date().toISOString(),
        aiPowered: result.aiPowered,
        fallbackNote: result.fallbackNote,
        draft,
      };
      setMessages((prev) => [...prev, assistantMsg]);

      if (shopState.settings.voiceReplyEnabled) {
        speakAloud(
          result.replyText,
          shopState.settings.language,
          () => setOrbState('speaking'),
          () => setOrbState('idle'),
        );
      } else {
        setOrbState(result.intent === 'unknown' ? 'error' : 'idle');
        if (result.intent === 'unknown') {
          window.setTimeout(() => setOrbState('idle'), 1400);
        }
      }
    },
    [shopState],
  );

  // Confirm an extracted financial or stock draft
  const handleConfirmDraft = useCallback(
    (messageId: string, edited: PendingActionDraft) => {
      if (edited.intent === 'record_sale' && edited.amount) {
        handleAddTransaction({
          type: 'sale',
          amount: edited.amount,
          description: edited.description,
          paymentMode: edited.paymentMode ?? 'cash',
          source: 'voice',
        });
      } else if (edited.intent === 'record_expense' && edited.amount) {
        handleAddTransaction({
          type: 'expense',
          amount: edited.amount,
          description: edited.description,
          paymentMode: edited.paymentMode ?? 'cash',
          source: 'voice',
        });
      } else if (
        (edited.intent === 'record_udhaar_given' ||
          edited.intent === 'record_udhaar_payment') &&
        edited.amount
      ) {
        handleRecordUdhaarChange({
          customerName: edited.customerName || 'Customer',
          kind:
            edited.intent === 'record_udhaar_given'
              ? 'udhaar_given'
              : 'udhaar_payment',
          amount: edited.amount,
          paymentMode: edited.paymentMode ?? 'cash',
          description: edited.description,
          source: 'voice',
        });
      } else if (
        edited.intent === 'update_inventory' &&
        edited.productName &&
        edited.quantityDelta
      ) {
        const matched = findMatchingInventoryItem(
          shopState.inventory,
          edited.productName,
        );
        if (matched) {
          handleAdjustStock(matched.id, edited.quantityDelta);
        } else {
          handleAddProduct({
            name: edited.productName,
            category: 'General',
            quantity: Math.max(0, edited.quantityDelta),
            unit: edited.unit || 'units',
            price: 100,
            lowStockThreshold: 5,
          });
        }
      }

      setMessages((prev) =>
        prev.map((m) =>
          m.id === messageId && m.draft
            ? { ...m, draft: { ...edited, status: 'confirmed' } }
            : m,
        ),
      );
      setOrbState('success');
      window.setTimeout(() => setOrbState('idle'), 1600);
    },
    [
      handleAddTransaction,
      handleRecordUdhaarChange,
      handleAdjustStock,
      handleAddProduct,
      shopState.inventory,
    ],
  );

  const handleCancelDraft = useCallback((messageId: string) => {
    setMessages((prev) =>
      prev.map((m) =>
        m.id === messageId && m.draft
          ? { ...m, draft: { ...m.draft, status: 'cancelled' } }
          : m,
      ),
    );
  }, []);

  const handleCompleteQuickPayment = useCallback(
    (payload: {
      amount: number;
      paymentMode: PaymentMode;
      description: string;
      customerId?: string;
      referenceId?: string;
    }) => {
      if (payload.customerId) {
        handleRecordUdhaarChange({
          customerId: payload.customerId,
          kind: 'udhaar_payment',
          amount: payload.amount,
          paymentMode: payload.paymentMode,
          description: payload.description,
          source: payload.paymentMode === 'upi' ? 'upi_terminal' : 'manual',
          referenceId: payload.referenceId,
        });
      } else {
        handleAddTransaction({
          type: 'sale',
          amount: payload.amount,
          description: payload.description,
          paymentMode: payload.paymentMode,
          source: payload.paymentMode === 'upi' ? 'upi_terminal' : 'manual',
          referenceId: payload.referenceId,
        });
      }
      setOrbState('success');
      window.setTimeout(() => setOrbState('idle'), 1400);
    },
    [handleAddTransaction, handleRecordUdhaarChange],
  );

  const handleExportData = useCallback(() => {
    const blob = new Blob([JSON.stringify(shopState, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `dukaanvoice-ledger-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }, [shopState]);

  const handleResetDemoData = useCallback(() => {
    const fresh = resetShopState();
    setShopState(fresh);
  }, []);

  const toggleTheme = () => {
    updateSettings({
      theme: shopState.settings.theme === 'light' ? 'dark' : 'light',
    });
  };

  const openPaymentForCustomer = (customerId = '', amount?: number) => {
    setPaymentModalCustomerId(customerId);
    setPaymentModalAmount(amount);
    setPaymentModalOpen(true);
  };

  return (
    <div className="min-h-screen bg-[#FAF9F5] dark:bg-[#0B1117] text-[#111827] dark:text-[#F4F6F8] flex">
      {/* Desktop Left Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 bg-white dark:bg-[#101720] border-r border-[#E6E2D8] dark:border-[#202B38] z-30">
        <div className="px-5 py-5 border-b border-[#ECE8DF] dark:border-[#1E2937]">
          <DukaanVoiceBrand
            size="md"
            subtitle={shopState.settings.shopName}
          />
        </div>

        <nav
          aria-label="Primary navigation"
          className="flex-1 px-3 py-4 space-y-1 overflow-y-auto"
        >
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeNav === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveNav(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 font-semibold'
                    : 'text-stone-600 dark:text-slate-400 hover:bg-[#F3F1EA] dark:hover:bg-[#1A2430] hover:text-stone-900 dark:hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-[#ECE8DF] dark:border-[#1E2937] space-y-3">
          <button
            type="button"
            onClick={() => openPaymentForCustomer()}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
          >
            <QrCode className="w-4 h-4" />
            Collect UPI / Cash
          </button>

          <div className="flex items-center justify-between pt-1">
            <span className="text-[11px] text-stone-500 dark:text-slate-400 truncate pr-2">
              {storageStatus.mode === 'local_demo' ? 'Local Demo Mode' : 'Cloud Synced'}
            </span>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={`Switch to ${shopState.settings.theme === 'light' ? 'dark' : 'light'} mode`}
              className="p-2 rounded-lg border border-[#E6E2D8] dark:border-[#263241] text-stone-600 dark:text-slate-300 hover:bg-stone-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              {shopState.settings.theme === 'light' ? (
                <Moon className="w-4 h-4" />
              ) : (
                <Sun className="w-4 h-4" />
              )}
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Top Context Bar */}
        <header className="sticky top-0 z-20 bg-[#FAF9F5]/95 dark:bg-[#0B1117]/95 border-b border-[#E6E2D8] dark:border-[#1E2937] px-4 sm:px-6 lg:px-8 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <DukaanVoiceBrand size="sm" className="lg:hidden shrink-0" />
            <span className="hidden lg:inline text-xs font-medium text-stone-500 dark:text-slate-400 truncate">
              {shopState.settings.shopName} · {storageStatus.label}
            </span>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={`Toggle ${shopState.settings.theme === 'light' ? 'dark' : 'light'} theme`}
              className="lg:hidden p-2 rounded-lg border border-[#E6E2D8] dark:border-[#263241] text-stone-700 dark:text-slate-200 cursor-pointer"
            >
              {shopState.settings.theme === 'light' ? (
                <Moon className="w-4 h-4" />
              ) : (
                <Sun className="w-4 h-4" />
              )}
            </button>
            <button
              type="button"
              onClick={() => openPaymentForCustomer()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <QrCode className="w-3.5 h-3.5" />
              Collect Payment
            </button>
          </div>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 pb-24 lg:pb-10 max-w-7xl w-full mx-auto">
          <AnimatePresence mode="wait">
            <motion.div
              key={activeNav}
              initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={prefersReducedMotion ? undefined : { opacity: 0, y: -6 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            >
              {activeNav === 'home' && (
                <div className="space-y-6">
                  {/* Hero Header */}
                  <div className="flex flex-col md:flex-row md:items-end justify-between gap-3">
                    <div>
                      <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                        Namaste, {shopState.settings.ownerName} · {shopState.settings.shopName}
                      </p>
                      <WordReveal
                        as="h1"
                        text="Speak Your Business. Manage Your Business."
                        className="mt-1 text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight text-stone-900 dark:text-white"
                      />
                    </div>
                    <p className="text-xs text-stone-500 dark:text-slate-400">
                      {new Date().toLocaleDateString('en-IN', {
                        weekday: 'long',
                        day: 'numeric',
                        month: 'long',
                        year: 'numeric',
                      })}
                    </p>
                  </div>

                  {/* Primary Anchor: 3D Voice Assistant + AI Chat */}
                  <VoiceAssistantPanel
                    shopState={shopState}
                    orbState={orbState}
                    messages={messages}
                    aiConfigured={storageStatus.aiConfigured}
                    onSendCommand={handleSendCommand}
                    onConfirmDraft={handleConfirmDraft}
                    onCancelDraft={handleCancelDraft}
                    onOrbStateChange={setOrbState}
                    onLanguageChange={(language) => updateSettings({ language })}
                    onToggleVoiceReply={() =>
                      updateSettings({
                        voiceReplyEnabled: !shopState.settings.voiceReplyEnabled,
                      })
                    }
                    onClearChat={handleClearChat}
                    compact
                  />

                  {/* Today's Business Overview KPI Row */}
                  <section aria-label="Today's business overview">
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                      <button
                        type="button"
                        onClick={() => setActiveNav('sales')}
                        className="text-left rounded-2xl bg-white dark:bg-[#131B24] border border-[#E6E2D8] dark:border-[#263241] hover:border-emerald-600/60 p-4 sm:p-5 transition-colors cursor-pointer"
                      >
                        <span className="text-xs font-medium text-stone-500 dark:text-slate-400">
                          Today&apos;s Sales
                        </span>
                        <AnimatedNumber
                          value={summary.todaySales}
                          className="mt-1.5 block font-mono text-2xl sm:text-3xl font-bold text-emerald-700 dark:text-emerald-400"
                        />
                        <span className="mt-1.5 block text-xs text-stone-500 dark:text-slate-400">
                          UPI {formatINR(summary.todayUpiTotal)} · Cash{' '}
                          {formatINR(summary.todayCashTotal)}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setActiveNav('analytics')}
                        className="text-left rounded-2xl bg-white dark:bg-[#131B24] border border-[#E6E2D8] dark:border-[#263241] hover:border-blue-600/60 p-4 sm:p-5 transition-colors cursor-pointer"
                      >
                        <span className="text-xs font-medium text-stone-500 dark:text-slate-400">
                          Today&apos;s Net Profit
                        </span>
                        <AnimatedNumber
                          value={summary.todayNet}
                          className="mt-1.5 block font-mono text-2xl sm:text-3xl font-bold text-blue-700 dark:text-blue-400"
                        />
                        <span className="mt-1.5 block text-xs text-stone-500 dark:text-slate-400">
                          Expenses {formatINR(summary.todayExpenses)} ·{' '}
                          {summary.todayTransactionCount} entries
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setActiveNav('udhaar')}
                        className="text-left rounded-2xl bg-white dark:bg-[#131B24] border border-[#E6E2D8] dark:border-[#263241] hover:border-amber-600/60 p-4 sm:p-5 transition-colors cursor-pointer"
                      >
                        <span className="text-xs font-medium text-stone-500 dark:text-slate-400">
                          Pending Udhaar
                        </span>
                        <AnimatedNumber
                          value={summary.totalUdhaarOutstanding}
                          className="mt-1.5 block font-mono text-2xl sm:text-3xl font-bold text-amber-700 dark:text-amber-400"
                        />
                        <span className="mt-1.5 block text-xs text-stone-500 dark:text-slate-400">
                          {summary.customersWithDueCount} customers with balance
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setActiveNav('inventory')}
                        className="text-left rounded-2xl bg-white dark:bg-[#131B24] border border-[#E6E2D8] dark:border-[#263241] hover:border-red-600/60 p-4 sm:p-5 transition-colors cursor-pointer"
                      >
                        <span className="text-xs font-medium text-stone-500 dark:text-slate-400">
                          Low Stock Items
                        </span>
                        <p className="mt-1.5 font-mono text-2xl sm:text-3xl font-bold text-red-600 dark:text-red-400 tabular-nums">
                          {summary.lowStockItems.length}
                        </p>
                        <span className="mt-1.5 block text-xs text-stone-500 dark:text-slate-400">
                          Stock value {formatINR(summary.inventoryValuation)}
                        </span>
                      </button>
                    </div>
                  </section>

                  {/* Lower Balanced 2-Column Workspace: Activity + Integrated Inventory & Udhaar Quick Actions */}
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
                    <div className="lg:col-span-7">
                      <RecentActivityList
                        activities={shopState.activities}
                        limit={6}
                        onViewAll={() => setActiveNav('sales')}
                      />
                    </div>

                    <div className="lg:col-span-5 flex flex-col gap-5">
                      {/* Low Stock Quick Restock Widget */}
                      <section className="rounded-2xl bg-white dark:bg-[#131B24] border border-[#E6E2D8] dark:border-[#263241] p-5">
                        <div className="flex items-center justify-between gap-2 mb-3.5">
                          <h2 className="text-base font-semibold text-stone-900 dark:text-white">
                            Inventory Alerts
                          </h2>
                          <button
                            type="button"
                            onClick={() => setActiveNav('inventory')}
                            className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                          >
                            Manage Stock
                          </button>
                        </div>

                        {summary.lowStockItems.length === 0 ? (
                          <p className="text-xs text-stone-500 dark:text-slate-400 py-3">
                            All {shopState.inventory.length} items are above minimum stock levels.
                          </p>
                        ) : (
                          <ul className="divide-y divide-[#ECE8DF] dark:divide-[#222D3B]">
                            {summary.lowStockItems.slice(0, 3).map((item) => (
                              <li
                                key={item.id}
                                className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3"
                              >
                                <div className="min-w-0">
                                  <p className="text-sm font-medium text-stone-900 dark:text-slate-100 truncate">
                                    {item.name}
                                  </p>
                                  <p className="text-xs text-red-600 dark:text-red-400 flex items-center gap-1">
                                    <AlertTriangle className="w-3 h-3 shrink-0" />
                                    <span>
                                      Only {item.quantity} {item.unit} left
                                    </span>
                                  </p>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => handleAdjustStock(item.id, 5)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 text-xs font-semibold hover:bg-emerald-100 dark:hover:bg-emerald-900/60 whitespace-nowrap shrink-0 cursor-pointer"
                                >
                                  <Plus className="w-3 h-3" />
                                  5 {item.unit}
                                </button>
                              </li>
                            ))}
                          </ul>
                        )}
                      </section>

                      {/* Top Udhaar Accounts with 1-Click Payment Collection */}
                      <section className="rounded-2xl bg-white dark:bg-[#131B24] border border-[#E6E2D8] dark:border-[#263241] p-5 flex-1">
                        <div className="flex items-center justify-between gap-2 mb-3.5">
                          <h2 className="text-base font-semibold text-stone-900 dark:text-white">
                            Top Udhaar Dues
                          </h2>
                          <button
                            type="button"
                            onClick={() => setActiveNav('udhaar')}
                            className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                          >
                            Open Khata
                          </button>
                        </div>

                        <ul className="divide-y divide-[#ECE8DF] dark:divide-[#222D3B]">
                          {[...shopState.customers]
                            .filter((c) => c.balance > 0)
                            .sort((a, b) => b.balance - a.balance)
                            .slice(0, 3)
                            .map((c) => (
                              <li
                                key={c.id}
                                className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3"
                              >
                                <div className="min-w-0">
                                  <p className="text-sm font-medium text-stone-900 dark:text-slate-100 truncate">
                                    {c.name}
                                  </p>
                                  <p className="text-xs font-mono font-semibold text-amber-700 dark:text-amber-400 tabular-nums">
                                    Due: {formatINR(c.balance)}
                                  </p>
                                </div>
                                <button
                                  type="button"
                                  onClick={() =>
                                    openPaymentForCustomer(c.id, c.balance)
                                  }
                                  className="px-3 py-1.5 rounded-lg bg-blue-50 dark:bg-blue-950/50 text-blue-800 dark:text-blue-300 text-xs font-semibold hover:bg-blue-100 dark:hover:bg-blue-900/60 whitespace-nowrap shrink-0 cursor-pointer"
                                >
                                  Settle UPI
                                </button>
                              </li>
                            ))}
                        </ul>
                      </section>
                    </div>
                  </div>
                </div>
              )}

              {activeNav === 'voice' && (
                <div className="space-y-6">
                  <div>
                    <WordReveal
                      as="h1"
                      text="Voice Assistant & Business Chat"
                      className="text-2xl sm:text-3xl font-bold text-stone-900 dark:text-white"
                    />
                    <p className="text-sm text-stone-600 dark:text-slate-400 mt-1">
                      Speak or type in Hindi, Hinglish, or English — every answer uses your real shop records
                    </p>
                  </div>
                  <VoiceAssistantPanel
                    shopState={shopState}
                    orbState={orbState}
                    messages={messages}
                    aiConfigured={storageStatus.aiConfigured}
                    onSendCommand={handleSendCommand}
                    onConfirmDraft={handleConfirmDraft}
                    onCancelDraft={handleCancelDraft}
                    onOrbStateChange={setOrbState}
                    onLanguageChange={(language) => updateSettings({ language })}
                    onToggleVoiceReply={() =>
                      updateSettings({
                        voiceReplyEnabled: !shopState.settings.voiceReplyEnabled,
                      })
                    }
                    onClearChat={handleClearChat}
                  />
                </div>
              )}

              {activeNav === 'sales' && (
                <SalesView
                  transactions={shopState.transactions}
                  todaySales={summary.todaySales}
                  todayExpenses={summary.todayExpenses}
                  todayUpiTotal={summary.todayUpiTotal}
                  todayCashTotal={summary.todayCashTotal}
                  onAddTransaction={handleAddTransaction}
                  onUpdateTransaction={handleUpdateTransaction}
                  onDeleteTransaction={handleDeleteTransaction}
                  onOpenPaymentModal={() => openPaymentForCustomer()}
                />
              )}

              {activeNav === 'udhaar' && (
                <UdhaarView
                  customers={shopState.customers}
                  transactions={shopState.transactions}
                  totalOutstanding={summary.totalUdhaarOutstanding}
                  shopName={shopState.settings.shopName}
                  ownerName={shopState.settings.ownerName}
                  upiId={shopState.settings.upiId}
                  defaultLanguage={shopState.settings.language}
                  aiConfigured={storageStatus.aiConfigured}
                  onAddCustomer={handleAddCustomer}
                  onRecordUdhaarChange={handleRecordUdhaarChange}
                  onLogReminder={handleLogReminder}
                  onUpdateCustomerPhone={handleUpdateCustomerPhone}
                />
              )}

              {activeNav === 'inventory' && (
                <InventoryView
                  items={shopState.inventory}
                  inventoryValuation={summary.inventoryValuation}
                  onAdjustStock={handleAdjustStock}
                  onAddProduct={handleAddProduct}
                  onDeleteProduct={handleDeleteProduct}
                />
              )}

              {activeNav === 'analytics' && (
                <Suspense
                  fallback={
                    <div className="py-16 text-center text-sm text-stone-500 dark:text-slate-400">
                      Loading business analytics...
                    </div>
                  }
                >
                  <AnalyticsView shopState={shopState} />
                </Suspense>
              )}

              {activeNav === 'settings' && (
                <SettingsView
                  settings={shopState.settings}
                  storageStatus={storageStatus}
                  onUpdateSettings={updateSettings}
                  onExportData={handleExportData}
                  onResetDemoData={handleResetDemoData}
                  onReplayOnboarding={() =>
                    updateSettings({ onboardingCompleted: false })
                  }
                />
              )}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>

      {/* Mobile Bottom Navigation (Compact <= 60px height, all 7 destinations accessible) */}
      <nav
        aria-label="Mobile navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 dark:bg-[#101720]/95 border-t border-[#E6E2D8] dark:border-[#202B38] px-1 py-1.5"
      >
        <div className="grid grid-cols-7 gap-0.5 max-w-lg mx-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeNav === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveNav(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`flex flex-col items-center justify-center py-1.5 rounded-lg text-[10px] font-medium transition-colors cursor-pointer ${
                  active
                    ? 'text-emerald-700 dark:text-emerald-400 font-semibold'
                    : 'text-stone-500 dark:text-slate-400'
                }`}
              >
                <Icon className="w-4 h-4 mb-0.5" />
                <span className="truncate max-w-full">{item.mobileLabel}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Quick UPI / Cash Payment Collection Modal */}
      <QuickPaymentModal
        key={`${paymentModalOpen}-${paymentModalCustomerId}-${paymentModalAmount ?? ''}`}
        open={paymentModalOpen}
        shopName={shopState.settings.shopName}
        upiId={shopState.settings.upiId}
        customers={shopState.customers}
        initialCustomerId={paymentModalCustomerId}
        initialAmount={paymentModalAmount}
        onClose={() => setPaymentModalOpen(false)}
        onCompletePayment={handleCompleteQuickPayment}
      />

      {/* Shopkeeper Onboarding Flow */}
      {!shopState.settings.onboardingCompleted && (
        <OnboardingModal
          initialLanguage={shopState.settings.language}
          initialShopName={shopState.settings.shopName}
          onComplete={({ language, shopName }) =>
            updateSettings({
              language,
              shopName,
              onboardingCompleted: true,
            })
          }
        />
      )}
    </div>
  );
}
