import type { LanguageMode, UdhaarCustomer } from '../types';
import { formatINR } from './businessLogic';

export type ReminderTone = 'polite' | 'friendly' | 'urgent';
export type ReminderChannel = 'whatsapp' | 'sms' | 'copy';

export interface ReminderTemplateParams {
  customerName: string;
  amount: number;
  shopName: string;
  ownerName?: string;
  upiId?: string;
  includeUpi?: boolean;
  language: LanguageMode;
  tone: ReminderTone;
}

export interface PendingReminderTarget {
  customer: UdhaarCustomer;
  daysSinceActivity: number;
  normalizedPhone: string | null;
}

/**
 * Normalizes Indian phone numbers to 12-digit E.164 without '+' (e.g. 919876543210).
 * Returns null if no valid 10-digit Indian mobile number can be extracted.
 */
export function normalizeIndianPhone(rawPhone: string): string | null {
  if (typeof rawPhone !== 'string') return null;
  const digits = rawPhone.replace(/\D/g, '');
  if (digits.length === 10 && /^[6-9]\d{9}$/.test(digits)) {
    return `91${digits}`;
  }
  if (digits.length === 12 && digits.startsWith('91') && /^91[6-9]\d{9}$/.test(digits)) {
    return digits;
  }
  if (digits.length === 11 && digits.startsWith('0') && /^0[6-9]\d{9}$/.test(digits)) {
    return `91${digits.slice(1)}`;
  }
  return null;
}

export function buildUpiPayUri(params: {
  upiId: string;
  shopName: string;
  amount: number;
  customerName: string;
}): string | null {
  const cleanUpi = params.upiId.trim();
  if (!/^[a-zA-Z0-9.\-_]{2,64}@[a-zA-Z]{2,32}$/.test(cleanUpi)) return null;
  if (!Number.isFinite(params.amount) || params.amount <= 0) return null;

  const qs = new URLSearchParams({
    pa: cleanUpi,
    pn: params.shopName.trim().slice(0, 60) || 'DukaanVoice Shop',
    am: params.amount.toFixed(2),
    cu: 'INR',
    tn: `Udhaar payment - ${params.customerName.trim().slice(0, 40)}`,
  });
  return `upi://pay?${qs.toString()}`;
}

export function buildPaymentReminderMessage(
  params: ReminderTemplateParams,
): string {
  const name = params.customerName.trim() || 'Customer';
  const amountStr = formatINR(Math.max(0, params.amount));
  const shop = params.shopName.trim() || 'Our Store';
  const upiId = params.upiId?.trim() || '';
  const includeUpi = params.includeUpi !== false && Boolean(upiId);

  let body = '';

  if (params.language === 'hindi') {
    if (params.tone === 'friendly') {
      body = `नमस्ते ${name} जी, ${shop} से संदेश। आपके खाते में ${amountStr} का उधार बाकी है। जब भी सुविधा हो, कृपया जमा कर दें। आपके सहयोग के लिए धन्यवाद!`;
    } else if (params.tone === 'urgent') {
      body = `नमस्ते ${name} जी, ${shop} में आपके खाते का ${amountStr} बकाया अभी तक लंबित है। कृपया आज यह राशि जमा कर खाता क्लियर करने का कष्ट करें। धन्यवाद।`;
    } else {
      body = `नमस्ते ${name} जी, ${shop} की ओर से विनम्र निवेदन है कि आपके उधार खाते में ${amountStr} बाकी हैं। कृपया समय मिलने पर भुगतान कर दें। धन्यवाद!`;
    }
    if (includeUpi) {
      body += `\n\nUPI ID: ${upiId}`;
    }
  } else if (params.language === 'english') {
    if (params.tone === 'friendly') {
      body = `Hello ${name}, warm greetings from ${shop}. Just a quick friendly reminder that your khata balance of ${amountStr} is pending. Feel free to settle via UPI or cash at your convenience. Thank you!`;
    } else if (params.tone === 'urgent') {
      body = `Hello ${name}, this is an important payment reminder from ${shop}. Your udhaar balance of ${amountStr} is overdue. Kindly clear the pending amount today. Thank you for your prompt cooperation.`;
    } else {
      body = `Namaste ${name}, gentle reminder from ${shop} regarding your pending udhaar balance of ${amountStr}. Kindly settle it whenever convenient. We appreciate your continued support!`;
    }
    if (includeUpi) {
      body += `\n\nPay via UPI ID: ${upiId}`;
    }
  } else {
    // Hinglish (default)
    if (params.tone === 'friendly') {
      body = `Namaste ${name} ji, ${shop} se friendly reminder. Aapke khate mein ${amountStr} udhaar baaki hai. Jab bhi aasani ho, UPI ya cash se clear kar dijiyega. Dhanyavaad!`;
    } else if (params.tone === 'urgent') {
      body = `Namaste ${name} ji, ${shop} par aapka ${amountStr} udhaar kaafi samay se pending hai. Kripya aaj hi payment karke apna khata clear kar dein. Aapke sahyog ke liye dhanyavaad.`;
    } else {
      body = `Namaste ${name} ji, ${shop} ki taraf se vinamra nivedan hai ki aapke udhaar khate mein ${amountStr} baaki hain. Kripya suvidha anusar bhugtan kar dein. Dhanyavaad!`;
    }
    if (includeUpi) {
      body += `\n\nUPI ID: ${upiId}`;
    }
  }

  return body;
}

export function buildWhatsAppLink(
  rawPhone: string,
  message: string,
): string | null {
  const normalized = normalizeIndianPhone(rawPhone);
  if (!normalized || !message.trim()) return null;
  return `https://wa.me/${normalized}?text=${encodeURIComponent(message.trim())}`;
}

export function buildSmsLink(
  rawPhone: string,
  message: string,
): string | null {
  const normalized = normalizeIndianPhone(rawPhone);
  if (!normalized || !message.trim()) return null;
  return `sms:+${normalized}?body=${encodeURIComponent(message.trim())}`;
}

export function getPendingReminderTargets(
  customers: UdhaarCustomer[],
  now: Date = new Date(),
): PendingReminderTarget[] {
  return customers
    .filter((c) => c.balance > 0)
    .map((customer) => {
      const ts = new Date(customer.lastActivity).getTime();
      const diffDays = Number.isNaN(ts)
        ? 0
        : Math.max(0, Math.floor((now.getTime() - ts) / 86_400_000));
      return {
        customer,
        daysSinceActivity: diffDays,
        normalizedPhone: normalizeIndianPhone(customer.phone),
      };
    })
    .sort((a, b) => b.customer.balance - a.customer.balance);
}
