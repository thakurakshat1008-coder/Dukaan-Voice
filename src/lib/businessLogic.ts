import type {
  InterpretResponse,
  InventoryItem,
  LanguageMode,
  PaymentMode,
  ShopState,
  Transaction,
  UdhaarCustomer,
} from '../types';

export interface BusinessSummary {
  todaySales: number;
  todayExpenses: number;
  todayNet: number;
  todayTransactionCount: number;
  todayUpiTotal: number;
  todayCashTotal: number;
  totalSalesAllTime: number;
  totalExpensesAllTime: number;
  totalUdhaarOutstanding: number;
  customersWithDueCount: number;
  lowStockItems: InventoryItem[];
  inventoryValuation: number;
}

export interface AnalyticsBucket {
  label: string;
  sales: number;
  expenses: number;
  udhaarGiven: number;
  udhaarCollected: number;
  net: number;
}

export interface PaymentBreakdown {
  name: string;
  mode: PaymentMode;
  value: number;
  count: number;
}

export function isSameDay(isoA: string, referenceDate: Date): boolean {
  const d = new Date(isoA);
  if (Number.isNaN(d.getTime())) return false;
  return (
    d.getFullYear() === referenceDate.getFullYear() &&
    d.getMonth() === referenceDate.getMonth() &&
    d.getDate() === referenceDate.getDate()
  );
}

export function formatINR(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const sign = safe < 0 ? '-' : '';
  const abs = Math.abs(Math.round(safe));
  return `${sign}₹${abs.toLocaleString('en-IN')}`;
}

export function formatRelativeTime(iso: string, now: Date = new Date()): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const diffMs = now.getTime() - date.getTime();
  const diffMin = Math.floor(diffMs / 60000);
  if (diffMin < 1) return 'Just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (isSameDay(iso, now)) {
    return `Today, ${date.toLocaleTimeString('en-IN', {
      hour: 'numeric',
      minute: '2-digit',
    })}`;
  }
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (isSameDay(iso, yesterday)) {
    return `Yesterday, ${date.toLocaleTimeString('en-IN', {
      hour: 'numeric',
      minute: '2-digit',
    })}`;
  }
  if (diffHr < 168) {
    return date.toLocaleDateString('en-IN', {
      weekday: 'short',
      hour: 'numeric',
      minute: '2-digit',
    });
  }
  return date.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
  });
}

export function computeBusinessSummary(
  state: Pick<ShopState, 'transactions' | 'customers' | 'inventory'>,
  now: Date = new Date(),
): BusinessSummary {
  let todaySales = 0;
  let todayExpenses = 0;
  let todayTransactionCount = 0;
  let todayUpiTotal = 0;
  let todayCashTotal = 0;
  let totalSalesAllTime = 0;
  let totalExpensesAllTime = 0;

  for (const tx of state.transactions) {
    const amt = Number.isFinite(tx.amount) ? tx.amount : 0;
    const isToday = isSameDay(tx.timestamp, now);

    if (tx.type === 'sale') {
      totalSalesAllTime += amt;
      if (isToday) {
        todaySales += amt;
        todayTransactionCount += 1;
        if (tx.paymentMode === 'upi') todayUpiTotal += amt;
        if (tx.paymentMode === 'cash') todayCashTotal += amt;
      }
    } else if (tx.type === 'expense') {
      totalExpensesAllTime += amt;
      if (isToday) {
        todayExpenses += amt;
        todayTransactionCount += 1;
      }
    } else if (tx.type === 'udhaar_payment') {
      if (isToday) {
        todayTransactionCount += 1;
        if (tx.paymentMode === 'upi') todayUpiTotal += amt;
        if (tx.paymentMode === 'cash') todayCashTotal += amt;
      }
    } else if (tx.type === 'udhaar_given' && isToday) {
      todayTransactionCount += 1;
    }
  }

  let totalUdhaarOutstanding = 0;
  let customersWithDueCount = 0;
  for (const c of state.customers) {
    if (c.balance > 0) {
      totalUdhaarOutstanding += c.balance;
      customersWithDueCount += 1;
    }
  }

  const lowStockItems = state.inventory.filter(
    (item) => item.quantity <= item.lowStockThreshold,
  );
  const inventoryValuation = state.inventory.reduce(
    (sum, item) => sum + Math.max(0, item.quantity) * Math.max(0, item.price),
    0,
  );

  return {
    todaySales,
    todayExpenses,
    todayNet: todaySales - todayExpenses,
    todayTransactionCount,
    todayUpiTotal,
    todayCashTotal,
    totalSalesAllTime,
    totalExpensesAllTime,
    totalUdhaarOutstanding,
    customersWithDueCount,
    lowStockItems,
    inventoryValuation,
  };
}

export function computeAnalyticsSeries(
  transactions: Transaction[],
  period: 'daily' | 'weekly' | 'monthly',
  now: Date = new Date(),
): AnalyticsBucket[] {
  const buckets: AnalyticsBucket[] = [];

  if (period === 'daily') {
    // Last 7 days
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
      const label =
        i === 0
          ? 'Today'
          : d.toLocaleDateString('en-IN', { weekday: 'short' });
      const bucket: AnalyticsBucket = {
        label,
        sales: 0,
        expenses: 0,
        udhaarGiven: 0,
        udhaarCollected: 0,
        net: 0,
      };
      for (const tx of transactions) {
        if (isSameDay(tx.timestamp, d)) {
          if (tx.type === 'sale') bucket.sales += tx.amount;
          else if (tx.type === 'expense') bucket.expenses += tx.amount;
          else if (tx.type === 'udhaar_given') bucket.udhaarGiven += tx.amount;
          else if (tx.type === 'udhaar_payment')
            bucket.udhaarCollected += tx.amount;
        }
      }
      bucket.net = bucket.sales - bucket.expenses;
      buckets.push(bucket);
    }
  } else if (period === 'weekly') {
    // Last 4 weeks
    for (let w = 3; w >= 0; w--) {
      const end = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate() - w * 7,
        23,
        59,
        59,
      );
      const start = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate() - w * 7 - 6,
        0,
        0,
        0,
      );
      const label = w === 0 ? 'This Week' : `${w}w ago`;
      const bucket: AnalyticsBucket = {
        label,
        sales: 0,
        expenses: 0,
        udhaarGiven: 0,
        udhaarCollected: 0,
        net: 0,
      };
      for (const tx of transactions) {
        const t = new Date(tx.timestamp).getTime();
        if (t >= start.getTime() && t <= end.getTime()) {
          if (tx.type === 'sale') bucket.sales += tx.amount;
          else if (tx.type === 'expense') bucket.expenses += tx.amount;
          else if (tx.type === 'udhaar_given') bucket.udhaarGiven += tx.amount;
          else if (tx.type === 'udhaar_payment')
            bucket.udhaarCollected += tx.amount;
        }
      }
      bucket.net = bucket.sales - bucket.expenses;
      buckets.push(bucket);
    }
  } else {
    // Last 6 months
    for (let m = 5; m >= 0; m--) {
      const ref = new Date(now.getFullYear(), now.getMonth() - m, 1);
      const label = ref.toLocaleDateString('en-IN', { month: 'short' });
      const bucket: AnalyticsBucket = {
        label,
        sales: 0,
        expenses: 0,
        udhaarGiven: 0,
        udhaarCollected: 0,
        net: 0,
      };
      for (const tx of transactions) {
        const d = new Date(tx.timestamp);
        if (
          d.getFullYear() === ref.getFullYear() &&
          d.getMonth() === ref.getMonth()
        ) {
          if (tx.type === 'sale') bucket.sales += tx.amount;
          else if (tx.type === 'expense') bucket.expenses += tx.amount;
          else if (tx.type === 'udhaar_given') bucket.udhaarGiven += tx.amount;
          else if (tx.type === 'udhaar_payment')
            bucket.udhaarCollected += tx.amount;
        }
      }
      bucket.net = bucket.sales - bucket.expenses;
      buckets.push(bucket);
    }
  }

  return buckets;
}

export function computePaymentBreakdown(
  transactions: Transaction[],
): PaymentBreakdown[] {
  const map: Record<PaymentMode, { value: number; count: number; name: string }> =
    {
      upi: { name: 'UPI / QR', value: 0, count: 0 },
      cash: { name: 'Cash', value: 0, count: 0 },
      card: { name: 'Card', value: 0, count: 0 },
      udhaar: { name: 'Udhaar Credit', value: 0, count: 0 },
    };

  for (const tx of transactions) {
    if (tx.type === 'sale' || tx.type === 'udhaar_payment') {
      const mode = tx.paymentMode || 'cash';
      map[mode].value += tx.amount;
      map[mode].count += 1;
    } else if (tx.type === 'udhaar_given') {
      map.udhaar.value += tx.amount;
      map.udhaar.count += 1;
    }
  }

  return (Object.keys(map) as PaymentMode[])
    .map((mode) => ({
      mode,
      name: map[mode].name,
      value: map[mode].value,
      count: map[mode].count,
    }))
    .filter((entry) => entry.value > 0);
}

export function validatePositiveAmount(raw: unknown): number | null {
  const num = typeof raw === 'number' ? raw : Number(String(raw).replace(/,/g, '').trim());
  if (!Number.isFinite(num) || num <= 0 || num > 100_000_000) return null;
  return Math.round(num * 100) / 100;
}

export function findMatchingCustomer(
  customers: UdhaarCustomer[],
  queryName: string,
): UdhaarCustomer | undefined {
  const normalized = queryName.trim().toLowerCase();
  if (!normalized) return undefined;
  return (
    customers.find((c) => c.name.toLowerCase() === normalized) ||
    customers.find((c) => c.name.toLowerCase().includes(normalized)) ||
    customers.find((c) => normalized.includes(c.name.toLowerCase().split(' ')[0]))
  );
}

export function findMatchingInventoryItem(
  inventory: InventoryItem[],
  queryName: string,
): InventoryItem | undefined {
  const normalized = queryName.trim().toLowerCase();
  if (!normalized) return undefined;
  return (
    inventory.find((i) => i.name.toLowerCase() === normalized) ||
    inventory.find((i) => i.name.toLowerCase().includes(normalized)) ||
    inventory.find((i) =>
      normalized.includes(i.name.toLowerCase().split(' ')[0]),
    )
  );
}

function extractFirstNumber(text: string): number | null {
  // Support Devanagari numerals as well as ASCII digits
  const converted = text.replace(/[०-९]/g, (d) =>
    String('०१२३४५६७८९'.indexOf(d)),
  );
  const match = converted.match(/(\d+(?:,\d+)*(?:\.\d+)?)/);
  if (!match) return null;
  const val = Number(match[1].replace(/,/g, ''));
  return Number.isFinite(val) && val > 0 ? val : null;
}

function detectPaymentMode(lower: string): PaymentMode {
  if (/(upi|gpay|google pay|phonepe|paytm|qr|online|bhim)/i.test(lower)) {
    return 'upi';
  }
  if (/(card|debit|credit card|swipe)/i.test(lower)) {
    return 'card';
  }
  return 'cash';
}

function extractCustomerName(
  text: string,
  existingCustomers: UdhaarCustomer[],
): string | undefined {
  const lower = text.toLowerCase();
  // First check known customers
  for (const c of existingCustomers) {
    const firstName = c.name.split(' ')[0].toLowerCase();
    if (lower.includes(c.name.toLowerCase()) || (firstName.length >= 3 && lower.includes(firstName))) {
      return c.name;
    }
  }
  // Pattern: "<Name> ko ..." or "<Name> ne ..." or "<Name> ka ..." or "to <Name>" or "from <Name>"
  const patterns = [
    /^([a-zA-Z\u0900-\u097F]+(?:\s+[a-zA-Z\u0900-\u097F]+)?)\s+(?:ko|ne|ka|ki|ke|ji)\b/i,
    /\b(?:to|from|for)\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)/,
    /\b([A-Za-z]+)\s+(?:paid|owes|credit|udhaar|udhar)/i,
  ];
  const stopWords = new Set([
    'aaj',
    'kal',
    'meri',
    'mera',
    'mere',
    'total',
    'kitna',
    'kitni',
    'rupaye',
    'rupees',
    'rs',
    'sales',
    'sale',
    'udhaar',
    'udhar',
    'credit',
    'payment',
    'cash',
    'upi',
  ]);
  for (const re of patterns) {
    const m = text.match(re);
    if (m && m[1]) {
      const candidate = m[1].trim();
      if (!stopWords.has(candidate.toLowerCase()) && candidate.length >= 2) {
        return candidate
          .split(' ')
          .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
          .join(' ');
      }
    }
  }
  return undefined;
}

/**
 * Deterministic Hinglish/Hindi/English fallback parser and grounded business Q&A engine.
 * Always computes answers strictly from real stored state — never fabricates figures.
 */
export function interpretCommandLocally(
  rawText: string,
  state: Pick<ShopState, 'transactions' | 'customers' | 'inventory'>,
  language: LanguageMode = 'hinglish',
  now: Date = new Date(),
  fallbackNote?: string,
): InterpretResponse {
  const text = rawText.trim();
  const lower = text.toLowerCase();
  const summary = computeBusinessSummary(state, now);

  if (!text) {
    return {
      intent: 'unknown',
      confidence: 0,
      replyText:
        language === 'english'
          ? 'Please speak or type a command, like "Record 1500 rupees sales today".'
          : 'Kripya kuch bolein ya likhein, jaise "Aaj 1500 rupaye ki sales hui".',
      requiresConfirmation: false,
      aiPowered: false,
      fallbackNote,
    };
  }

  // 1. Business Questions (Q&A grounded in actual records)
  const isQuestion =
    /\?$/.test(text) ||
    /(kitna|kitni|how much|what is|batao|bataiye|show|check|baaki|baki|total|low stock|kam stock|khatam)/i.test(
      lower,
    );

  if (isQuestion) {
    // Customer specific udhaar check
    const matchedCustomerName = extractCustomerName(text, state.customers);
    if (/(udhaar|udhar|baaki|baki|credit|due|balance|khata)/i.test(lower)) {
      if (matchedCustomerName) {
        const cust = findMatchingCustomer(state.customers, matchedCustomerName);
        if (cust) {
          const reply =
            language === 'english'
              ? `${cust.name} currently has an outstanding udhaar balance of ${formatINR(cust.balance)}.`
              : `${cust.name} ka abhi ${formatINR(cust.balance)} udhaar baaki hai.`;
          return {
            intent: 'business_query',
            confidence: 0.94,
            customerName: cust.name,
            amount: cust.balance,
            replyText: reply,
            requiresConfirmation: false,
            aiPowered: false,
            fallbackNote,
          };
        }
        return {
          intent: 'business_query',
          confidence: 0.85,
          customerName: matchedCustomerName,
          replyText:
            language === 'english'
              ? `No udhaar record found for ${matchedCustomerName}. Total shop udhaar is ${formatINR(summary.totalUdhaarOutstanding)}.`
              : `${matchedCustomerName} ke naam se koi udhaar record nahi mila. Dukaan ka kul udhaar ${formatINR(summary.totalUdhaarOutstanding)} hai.`,
          requiresConfirmation: false,
          aiPowered: false,
          fallbackNote,
        };
      }

      const topDue = [...state.customers]
        .filter((c) => c.balance > 0)
        .sort((a, b) => b.balance - a.balance)
        .slice(0, 3)
        .map((c) => `${c.name} (${formatINR(c.balance)})`)
        .join(', ');

      return {
        intent: 'business_query',
        confidence: 0.92,
        amount: summary.totalUdhaarOutstanding,
        replyText:
          language === 'english'
            ? `Total outstanding udhaar across ${summary.customersWithDueCount} customers is ${formatINR(summary.totalUdhaarOutstanding)}.${topDue ? ` Highest dues: ${topDue}.` : ''}`
            : `Kul ${summary.customersWithDueCount} grahakon par ${formatINR(summary.totalUdhaarOutstanding)} udhaar baaki hai.${topDue ? ` Sabse zyada: ${topDue}.` : ''}`,
        requiresConfirmation: false,
        aiPowered: false,
        fallbackNote,
      };
    }

    // Low stock / inventory query
    if (/(stock|inventory|saman|item|kam|low|khatam)/i.test(lower)) {
      if (summary.lowStockItems.length === 0) {
        return {
          intent: 'business_query',
          confidence: 0.9,
          replyText:
            language === 'english'
              ? `All ${state.inventory.length} products are well stocked right now.`
              : `Sabhi ${state.inventory.length} items ka stock abhi theek hai, koi item kam nahi hai.`,
          requiresConfirmation: false,
          aiPowered: false,
          fallbackNote,
        };
      }
      const list = summary.lowStockItems
        .map((i) => `${i.name} (${i.quantity} ${i.unit})`)
        .join(', ');
      return {
        intent: 'business_query',
        confidence: 0.92,
        replyText:
          language === 'english'
            ? `${summary.lowStockItems.length} items are running low: ${list}.`
            : `${summary.lowStockItems.length} items ka stock kam hai: ${list}.`,
        requiresConfirmation: false,
        aiPowered: false,
        fallbackNote,
      };
    }

    // Expense query
    if (/(kharcha|expense|spent|cost)/i.test(lower)) {
      return {
        intent: 'business_query',
        confidence: 0.9,
        amount: summary.todayExpenses,
        replyText:
          language === 'english'
            ? `Today's recorded expenses are ${formatINR(summary.todayExpenses)}. Net balance today is ${formatINR(summary.todayNet)}.`
            : `Aaj ka kul kharcha ${formatINR(summary.todayExpenses)} hai. Aaj ki net kamai ${formatINR(summary.todayNet)} hai.`,
        requiresConfirmation: false,
        aiPowered: false,
        fallbackNote,
      };
    }

    // Sales / revenue / summary query
    if (/(sale|sales|bikri|kamai|revenue|earning|aaj|today|upi|cash)/i.test(lower)) {
      return {
        intent: 'business_query',
        confidence: 0.95,
        amount: summary.todaySales,
        replyText:
          language === 'english'
            ? `Today's total sales are ${formatINR(summary.todaySales)} (UPI: ${formatINR(summary.todayUpiTotal)}, Cash: ${formatINR(summary.todayCashTotal)}), with ${formatINR(summary.todayExpenses)} in expenses.`
            : `Aaj ki kul sales ${formatINR(summary.todaySales)} hui hai (UPI: ${formatINR(summary.todayUpiTotal)}, Cash: ${formatINR(summary.todayCashTotal)}), aur kharcha ${formatINR(summary.todayExpenses)} hai.`,
        requiresConfirmation: false,
        aiPowered: false,
        fallbackNote,
      };
    }
  }

  const amount = extractFirstNumber(text);
  const paymentMode = detectPaymentMode(lower);

  // 2. Udhaar Payment Received (customer paid back)
  if (
    /(jama|wapas|lotaya|lautaya|clear|settle|paid back|received from|udhaar diya wapas|udhaar chukaya)/i.test(
      lower,
    ) ||
    (/(udhaar|udhar|credit)/i.test(lower) && /(mila|mile|received|paid|diya wapas|jama)/i.test(lower))
  ) {
    const customerName = extractCustomerName(text, state.customers) || 'Customer';
    if (amount) {
      return {
        intent: 'record_udhaar_payment',
        confidence: 0.9,
        amount,
        customerName,
        paymentMode,
        description: `${customerName} udhaar payment (${paymentMode.toUpperCase()})`,
        replyText:
          language === 'english'
            ? `Ready to record ${formatINR(amount)} udhaar payment received from ${customerName} via ${paymentMode.toUpperCase()}. Please review and confirm.`
            : `${customerName} se ${formatINR(amount)} udhaar jama (${paymentMode.toUpperCase()}) darj karne ke liye taiyaar hai. Kripya confirm karein.`,
        requiresConfirmation: true,
        aiPowered: false,
        fallbackNote,
      };
    }
  }

  // 3. Udhaar Given
  if (/(udhaar|udhar|credit|khata|baaki likh|baki likh|धार|उधार)/i.test(lower)) {
    const customerName = extractCustomerName(text, state.customers) || 'Customer';
    if (amount) {
      return {
        intent: 'record_udhaar_given',
        confidence: 0.93,
        amount,
        customerName,
        paymentMode: 'udhaar',
        description: `${customerName} ko udhaar diya`,
        replyText:
          language === 'english'
            ? `Extracted udhaar of ${formatINR(amount)} for ${customerName}. Review details below and confirm to update khata.`
            : `${customerName} ke khate mein ${formatINR(amount)} udhaar likhne ke liye taiyaar hai. Kripya jaanch kar confirm karein.`,
        requiresConfirmation: true,
        aiPowered: false,
        fallbackNote,
      };
    }
  }

  // 4. Inventory Stock Update
  if (/(stock|inventory|godown|packet|kg|kilo|liter|litre|bottle|bori|piece|pcs)/i.test(lower) && amount) {
    const isRemove = /(kam|nikal|becha|sold|minus|reduce|ghata)/i.test(lower);
    const delta = isRemove ? -Math.abs(amount) : Math.abs(amount);
    const unitMatch = lower.match(/\b(kg|kilo|g|gram|liter|litre|l|packet|packets|pcs|piece|pieces|bottle|bottles|box|bori)\b/i);
    const unit = unitMatch ? unitMatch[1].toLowerCase() : 'units';

    // Try matching existing inventory product first
    let productName: string | undefined;
    for (const item of state.inventory) {
      const words = item.name.toLowerCase().split(/\s+/);
      if (
        lower.includes(item.name.toLowerCase()) ||
        words.some((w) => w.length >= 4 && lower.includes(w))
      ) {
        productName = item.name;
        break;
      }
    }
    if (!productName) {
      // Extract noun after unit or number
      const nounMatch = text.match(
        /(?:\d+(?:\.\d+)?\s*(?:kg|kilo|g|gram|liter|litre|l|packets?|pcs|pieces?|bottles?|box|bori)?\s+)([a-zA-Z\u0900-\u097F]+(?:\s+[a-zA-Z\u0900-\u097F]+)?)/i,
      );
      if (nounMatch && nounMatch[1]) {
        const cleaned = nounMatch[1]
          .replace(/\b(stock|mein|me|add|karo|jodo|kam|nikalo|becha|to|in)\b/gi, '')
          .trim();
        if (cleaned) {
          productName = cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
        }
      }
    }
    productName = productName || 'Kirana Item';

    return {
      intent: 'update_inventory',
      confidence: 0.88,
      productName,
      quantityDelta: delta,
      unit,
      description: `${delta > 0 ? 'Added' : 'Reduced'} ${Math.abs(delta)} ${unit} ${productName}`,
      replyText:
        language === 'english'
          ? `Ready to ${delta > 0 ? 'add' : 'deduct'} ${Math.abs(delta)} ${unit} for ${productName}. Please confirm stock update.`
          : `${productName} ke stock mein ${Math.abs(delta)} ${unit} ${delta > 0 ? 'jodne' : 'ghatane'} ke liye taiyaar hai. Confirm karein.`,
      requiresConfirmation: true,
      aiPowered: false,
      fallbackNote,
    };
  }

  // 5. Expense Recording
  if (/(kharcha|expense|spent|bill|rent|kiraya|bijli|electricity|purchase|kharida|saman laya|paid for)/i.test(lower) && amount) {
    return {
      intent: 'record_expense',
      confidence: 0.89,
      amount,
      paymentMode,
      description: text.length > 60 ? `${text.slice(0, 57)}...` : text,
      replyText:
        language === 'english'
          ? `Prepared expense of ${formatINR(amount)} (${paymentMode.toUpperCase()}). Review and confirm to save.`
          : `${formatINR(amount)} ka kharcha (${paymentMode.toUpperCase()}) darj karne ke liye taiyaar hai. Confirm karein.`,
      requiresConfirmation: true,
      aiPowered: false,
      fallbackNote,
    };
  }

  // 6. Sales Recording
  if (
    /(sale|sales|bikri|becha|sold|kamai|rupaye|rupees|rs|₹|upi|cash|mile|mila|galla|बिक्री|रुपये)/i.test(
      lower,
    ) &&
    amount
  ) {
    return {
      intent: 'record_sale',
      confidence: 0.93,
      amount,
      paymentMode,
      description: text.length > 60 ? `${text.slice(0, 57)}...` : text,
      replyText:
        language === 'english'
          ? `Got it! Extracted a ${paymentMode.toUpperCase()} sale of ${formatINR(amount)}. You can edit any detail before saving.`
          : `Samajh gaya! ${formatINR(amount)} ki ${paymentMode.toUpperCase()} sale nikali gayi hai. Save karne se pehle aap details badal sakte hain.`,
      requiresConfirmation: true,
      aiPowered: false,
      fallbackNote,
    };
  }

  return {
    intent: 'unknown',
    confidence: 0.25,
    replyText:
      language === 'english'
        ? 'I could not match a clear amount or business question. Try "Record 1500 rupees sales today", "Give 300 udhaar to Rahul", or "What are my sales today?"'
        : 'Mujhe sahi rakam ya sawaal samajh nahi aaya. Aise try karein: "Aaj 1500 rupaye ki sales hui", "Rahul ko 300 rupaye udhaar diya", ya "Meri aaj kitni sales hui?"',
    requiresConfirmation: false,
    aiPowered: false,
    fallbackNote,
  };
}
