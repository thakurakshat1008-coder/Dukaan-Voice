export type LanguageMode = 'hinglish' | 'hindi' | 'english';

export type PaymentMode = 'cash' | 'upi' | 'card' | 'udhaar';

export type TransactionType =
  | 'sale'
  | 'expense'
  | 'udhaar_given'
  | 'udhaar_payment';

export type NavSection =
  | 'home'
  | 'voice'
  | 'sales'
  | 'udhaar'
  | 'inventory'
  | 'analytics'
  | 'settings';

export type OrbState =
  | 'idle'
  | 'listening'
  | 'processing'
  | 'speaking'
  | 'success'
  | 'error';

export interface Transaction {
  id: string;
  type: TransactionType;
  amount: number;
  description: string;
  customerId?: string;
  customerName?: string;
  paymentMode: PaymentMode;
  timestamp: string; // ISO string
  source: 'voice' | 'manual' | 'upi_terminal';
  referenceId?: string;
}

export interface UdhaarCustomer {
  id: string;
  name: string;
  phone: string;
  balance: number; // Positive means customer owes shopkeeper
  lastActivity: string; // ISO string
  note?: string;
  lastReminderSentAt?: string;
  lastReminderChannel?: 'whatsapp' | 'sms' | 'copy';
}

export interface InventoryItem {
  id: string;
  name: string;
  category: string;
  quantity: number;
  unit: string;
  price: number;
  lowStockThreshold: number;
  updatedAt: string; // ISO string
}

export interface ActivityEvent {
  id: string;
  kind:
    | 'sale'
    | 'expense'
    | 'udhaar_given'
    | 'udhaar_payment'
    | 'inventory'
    | 'reminder';
  title: string;
  subtitle: string;
  amount?: number;
  timestamp: string;
}

export interface ShopSettings {
  shopName: string;
  ownerName: string;
  upiId: string;
  language: LanguageMode;
  theme: 'light' | 'dark';
  voiceReplyEnabled: boolean;
  onboardingCompleted: boolean;
}

export interface ShopState {
  transactions: Transaction[];
  customers: UdhaarCustomer[];
  inventory: InventoryItem[];
  activities: ActivityEvent[];
  settings: ShopSettings;
}

export type VoiceIntentType =
  | 'record_sale'
  | 'record_expense'
  | 'record_udhaar_given'
  | 'record_udhaar_payment'
  | 'update_inventory'
  | 'business_query'
  | 'unknown';

export interface PendingActionDraft {
  id: string;
  intent: Exclude<VoiceIntentType, 'business_query' | 'unknown'>;
  originalTranscript: string;
  amount?: number;
  description: string;
  customerName?: string;
  paymentMode?: PaymentMode;
  productName?: string;
  quantityDelta?: number;
  unit?: string;
  unitPrice?: number;
  timestamp: string;
  status: 'pending' | 'confirmed' | 'cancelled';
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: string;
  aiPowered?: boolean;
  fallbackNote?: string;
  draft?: PendingActionDraft;
  isError?: boolean;
}

export interface InterpretResponse {
  intent: VoiceIntentType;
  confidence: number;
  amount?: number;
  description?: string;
  customerName?: string;
  paymentMode?: PaymentMode;
  productName?: string;
  quantityDelta?: number;
  unit?: string;
  unitPrice?: number;
  replyText: string;
  requiresConfirmation: boolean;
  aiPowered: boolean;
  fallbackNote?: string;
}

export interface StorageStatus {
  mode: 'local_demo' | 'supabase';
  label: string;
  aiConfigured: boolean;
}
