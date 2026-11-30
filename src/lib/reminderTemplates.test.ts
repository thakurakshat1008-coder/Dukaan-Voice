import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildPaymentReminderMessage,
  buildSmsLink,
  buildUpiPayUri,
  buildWhatsAppLink,
  getPendingReminderTargets,
  normalizeIndianPhone,
} from './reminderTemplates';
import type { UdhaarCustomer } from '../types';

test('normalizeIndianPhone handles formatted Indian numbers and rejects invalid strings', () => {
  assert.equal(normalizeIndianPhone('+91 98765 43210'), '919876543210');
  assert.equal(normalizeIndianPhone('9876543210'), '919876543210');
  assert.equal(normalizeIndianPhone('09822311409'), '919822311409');
  assert.equal(normalizeIndianPhone('Not added'), null);
  assert.equal(normalizeIndianPhone('12345'), null);
  assert.equal(normalizeIndianPhone('javascript:alert(1)'), null);
});

test('buildPaymentReminderMessage generates accurate Hinglish, Hindi, and English templates', () => {
  const hinglish = buildPaymentReminderMessage({
    customerName: 'Rahul Sharma',
    amount: 1250,
    shopName: 'Shree Ganesh Kirana',
    upiId: 'shreeganesh@okicici',
    includeUpi: true,
    language: 'hinglish',
    tone: 'polite',
  });
  assert.match(hinglish, /Rahul Sharma/);
  assert.match(hinglish, /₹1,250/);
  assert.match(hinglish, /Shree Ganesh Kirana/);
  assert.match(hinglish, /shreeganesh@okicici/);

  const hindi = buildPaymentReminderMessage({
    customerName: 'Sunita Devi',
    amount: 640,
    shopName: 'Shree Ganesh Kirana',
    includeUpi: false,
    language: 'hindi',
    tone: 'friendly',
  });
  assert.match(hindi, /नमस्ते Sunita Devi/);
  assert.match(hindi, /₹640/);
  assert.doesNotMatch(hindi, /UPI ID:/);

  const englishUrgent = buildPaymentReminderMessage({
    customerName: 'Vikram Patel',
    amount: 2180,
    shopName: 'Shree Ganesh Kirana',
    upiId: 'shreeganesh@okicici',
    includeUpi: true,
    language: 'english',
    tone: 'urgent',
  });
  assert.match(englishUrgent, /overdue/i);
  assert.match(englishUrgent, /₹2,180/);
});

test('buildWhatsAppLink and buildSmsLink safely encode URLs and reject invalid phones', () => {
  const wa = buildWhatsAppLink('+91 98765 43210', 'Namaste ₹1,250 due');
  assert.ok(wa?.startsWith('https://wa.me/919876543210?text='));
  assert.match(wa!, /Namaste%20/);

  const sms = buildSmsLink('9876543210', 'Namaste ₹1,250 due');
  assert.ok(sms?.startsWith('sms:+919876543210?body='));

  assert.equal(buildWhatsAppLink('Not added', 'Hi'), null);
  assert.equal(buildSmsLink('bad-phone', 'Hi'), null);
});

test('buildUpiPayUri validates VPA and positive amount', () => {
  const uri = buildUpiPayUri({
    upiId: 'shop.kirana@okicici',
    shopName: 'Ganesh Store',
    amount: 500,
    customerName: 'Rahul',
  });
  assert.ok(uri?.startsWith('upi://pay?'));
  assert.match(uri!, /am=500\.00/);
  assert.equal(
    buildUpiPayUri({ upiId: 'invalid', shopName: 'X', amount: 100, customerName: 'A' }),
    null,
  );
});

test('getPendingReminderTargets filters positive dues, sorts highest first, and computes age', () => {
  const now = new Date('2026-11-30T12:00:00.000Z');
  const customers: UdhaarCustomer[] = [
    { id: '1', name: 'Zero Due', phone: '9876543210', balance: 0, lastActivity: '2026-11-29T12:00:00.000Z' },
    { id: '2', name: 'Small Due', phone: '9822311409', balance: 350, lastActivity: '2026-11-28T12:00:00.000Z' },
    { id: '3', name: 'Big Due', phone: '+91 99104 77812', balance: 2180, lastActivity: '2026-11-25T12:00:00.000Z' },
  ];
  const targets = getPendingReminderTargets(customers, now);
  assert.equal(targets.length, 2);
  assert.equal(targets[0].customer.name, 'Big Due');
  assert.equal(targets[0].daysSinceActivity, 5);
  assert.equal(targets[0].normalizedPhone, '919910477812');
  assert.equal(targets[1].customer.name, 'Small Due');
  assert.equal(targets[1].daysSinceActivity, 2);
});
