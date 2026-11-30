import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeAnalyticsSeries,
  computeBusinessSummary,
  computePaymentBreakdown,
  formatINR,
  interpretCommandLocally,
  validatePositiveAmount,
} from './businessLogic';
import type { InventoryItem, Transaction, UdhaarCustomer } from '../types';

const fixedNow = new Date('2026-11-30T14:30:00.000Z');

const sampleCustomers: UdhaarCustomer[] = [
  {
    id: 'c1',
    name: 'Rahul Sharma',
    phone: '9876543210',
    balance: 1250,
    lastActivity: '2026-11-29T10:00:00.000Z',
  },
  {
    id: 'c2',
    name: 'Sunita Devi',
    phone: '9822334455',
    balance: 480,
    lastActivity: '2026-11-30T09:00:00.000Z',
  },
];

const sampleInventory: InventoryItem[] = [
  {
    id: 'i1',
    name: 'Aashirvaad Atta',
    category: 'Grains',
    quantity: 4,
    unit: 'bag',
    price: 420,
    lowStockThreshold: 5,
    updatedAt: '2026-11-30T08:00:00.000Z',
  },
  {
    id: 'i2',
    name: 'Tata Salt',
    category: 'Staples',
    quantity: 28,
    unit: 'packet',
    price: 28,
    lowStockThreshold: 10,
    updatedAt: '2026-11-30T08:00:00.000Z',
  },
];

const sampleTransactions: Transaction[] = [
  {
    id: 't1',
    type: 'sale',
    amount: 2400,
    description: 'Morning counter sales',
    paymentMode: 'cash',
    timestamp: '2026-11-30T09:30:00.000Z',
    source: 'voice',
  },
  {
    id: 't2',
    type: 'sale',
    amount: 1600,
    description: 'UPI QR payments',
    paymentMode: 'upi',
    timestamp: '2026-11-30T11:15:00.000Z',
    source: 'upi_terminal',
  },
  {
    id: 't3',
    type: 'expense',
    amount: 500,
    description: 'Wholesale milk delivery',
    paymentMode: 'cash',
    timestamp: '2026-11-30T07:45:00.000Z',
    source: 'manual',
  },
  {
    id: 't4',
    type: 'sale',
    amount: 5200,
    description: 'Yesterday total sales',
    paymentMode: 'cash',
    timestamp: '2026-11-29T18:00:00.000Z',
    source: 'manual',
  },
];

const sampleState = {
  transactions: sampleTransactions,
  customers: sampleCustomers,
  inventory: sampleInventory,
};

test('formatINR formats Indian currency grouping correctly', () => {
  assert.equal(formatINR(1500), '₹1,500');
  assert.equal(formatINR(124500), '₹1,24,500');
  assert.equal(formatINR(-300), '-₹300');
});

test('validatePositiveAmount rejects invalid and non-positive values', () => {
  assert.equal(validatePositiveAmount('1,500'), 1500);
  assert.equal(validatePositiveAmount(250.5), 250.5);
  assert.equal(validatePositiveAmount(0), null);
  assert.equal(validatePositiveAmount(-100), null);
  assert.equal(validatePositiveAmount('abc'), null);
});

test('computeBusinessSummary aggregates today metrics, udhaar, and low stock accurately', () => {
  const summary = computeBusinessSummary(sampleState, fixedNow);
  assert.equal(summary.todaySales, 4000);
  assert.equal(summary.todayExpenses, 500);
  assert.equal(summary.todayNet, 3500);
  assert.equal(summary.todayUpiTotal, 1600);
  assert.equal(summary.todayCashTotal, 2400);
  assert.equal(summary.totalUdhaarOutstanding, 1730);
  assert.equal(summary.customersWithDueCount, 2);
  assert.equal(summary.lowStockItems.length, 1);
  assert.equal(summary.lowStockItems[0].name, 'Aashirvaad Atta');
});

test('interpretCommandLocally parses Hinglish sales recording accurately', () => {
  const res = interpretCommandLocally(
    'Aaj 1500 rupaye ki sales hui',
    sampleState,
    'hinglish',
    fixedNow,
  );
  assert.equal(res.intent, 'record_sale');
  assert.equal(res.amount, 1500);
  assert.equal(res.paymentMode, 'cash');
  assert.equal(res.requiresConfirmation, true);
});

test('interpretCommandLocally parses UPI sales recording accurately', () => {
  const res = interpretCommandLocally(
    '850 rupaye UPI se sales hui',
    sampleState,
    'hinglish',
    fixedNow,
  );
  assert.equal(res.intent, 'record_sale');
  assert.equal(res.amount, 850);
  assert.equal(res.paymentMode, 'upi');
});

test('interpretCommandLocally parses Hinglish udhaar given command', () => {
  const res = interpretCommandLocally(
    'Rahul ko 300 rupaye udhaar diya',
    sampleState,
    'hinglish',
    fixedNow,
  );
  assert.equal(res.intent, 'record_udhaar_given');
  assert.equal(res.customerName, 'Rahul Sharma');
  assert.equal(res.amount, 300);
  assert.equal(res.requiresConfirmation, true);
});

test('interpretCommandLocally parses udhaar repayment command', () => {
  const res = interpretCommandLocally(
    'Rahul ne 200 rupaye UPI se jama kiye',
    sampleState,
    'hinglish',
    fixedNow,
  );
  assert.equal(res.intent, 'record_udhaar_payment');
  assert.equal(res.customerName, 'Rahul Sharma');
  assert.equal(res.amount, 200);
  assert.equal(res.paymentMode, 'upi');
});

test('interpretCommandLocally parses inventory stock additions and reductions', () => {
  const addRes = interpretCommandLocally(
    '10 packet Tata Salt stock mein add karo',
    sampleState,
    'hinglish',
    fixedNow,
  );
  assert.equal(addRes.intent, 'update_inventory');
  assert.equal(addRes.productName, 'Tata Salt');
  assert.equal(addRes.quantityDelta, 10);

  const subRes = interpretCommandLocally(
    '2 bag Aashirvaad Atta stock kam karo',
    sampleState,
    'hinglish',
    fixedNow,
  );
  assert.equal(subRes.intent, 'update_inventory');
  assert.equal(subRes.productName, 'Aashirvaad Atta');
  assert.equal(subRes.quantityDelta, -2);
});

test('interpretCommandLocally answers business queries strictly from real records', () => {
  const salesQuery = interpretCommandLocally(
    'Meri aaj kitni sales hui?',
    sampleState,
    'hinglish',
    fixedNow,
  );
  assert.equal(salesQuery.intent, 'business_query');
  assert.equal(salesQuery.requiresConfirmation, false);
  assert.match(salesQuery.replyText, /₹4,000/);

  const udhaarQuery = interpretCommandLocally(
    'Rahul ka kitna udhaar baaki hai?',
    sampleState,
    'hinglish',
    fixedNow,
  );
  assert.equal(udhaarQuery.intent, 'business_query');
  assert.match(udhaarQuery.replyText, /Rahul Sharma/);
  assert.match(udhaarQuery.replyText, /₹1,250/);
});

test('computeAnalyticsSeries and computePaymentBreakdown calculate real buckets', () => {
  const daily = computeAnalyticsSeries(sampleTransactions, 'daily', fixedNow);
  assert.equal(daily.length, 7);
  assert.equal(daily[6].label, 'Today');
  assert.equal(daily[6].sales, 4000);
  assert.equal(daily[6].expenses, 500);
  assert.equal(daily[5].sales, 5200);

  const breakdown = computePaymentBreakdown(sampleTransactions);
  const cash = breakdown.find((b) => b.mode === 'cash');
  const upi = breakdown.find((b) => b.mode === 'upi');
  assert.equal(cash?.value, 7600);
  assert.equal(upi?.value, 1600);
});
