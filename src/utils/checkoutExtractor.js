/**
 * checkoutExtractor.js
 *
 * Extracts structured customer checkout fields (Name, 10-digit Phone Number,
 * Delivery Address, Payment Method) from natural voice transcripts or chat inputs.
 * Only extracts explicit user-provided values; never trusts or scrapes vague agent text.
 */

import { normalizePaymentMethod } from '../store/useCheckoutStore.js';

const NON_NAME_WORDS = new Set([
  'order', 'ordering', 'looking', 'hungry', 'ready', 'done', 'paying', 'buying',
  'here', 'there', 'calling', 'speaking', 'asking', 'cash', 'upi', 'card',
  'delivery', 'takeaway', 'dine', 'catering', 'yes', 'no', 'okay', 'ok', 'sure',
  'fine', 'good', 'great', 'thanks', 'thank', 'hello', 'hi', 'hey', 'interested',
]);

export function extractCustomerNameFromText(text = '', { expectingName = false } = {}) {
  const raw = String(text || '').trim();
  if (!raw) return null;

  const patterns = [
    /(?:my\s+name\s+is|name\s+is|call\s+me|this\s+is|i\s*am|i'm)\s+([a-zA-Z][a-zA-Z.\s]{1,40}?)(?:\s*(?:,|\.|and\s+(?:my|phone|number|mobile|address|deliver|i\s+live|pay)|$))/i,
  ];

  for (const rx of patterns) {
    const m = raw.match(rx);
    if (m && m[1]) {
      const cleaned = m[1].trim().replace(/\s+/g, ' ');
      const words = cleaned.toLowerCase().split(/\s+/);
      if (words.length >= 1 && words.length <= 4 && !words.some((w) => NON_NAME_WORDS.has(w))) {
        return cleaned;
      }
    }
  }

  // If the assistant explicitly just asked for the customer's name
  if (expectingName && /^[a-zA-Z][a-zA-Z.\s]{1,35}$/.test(raw)) {
    const words = raw.toLowerCase().split(/\s+/);
    if (words.length <= 3 && !words.some((w) => NON_NAME_WORDS.has(w))) {
      return raw.replace(/\s+/g, ' ').trim();
    }
  }

  return null;
}

export function extractPhoneFromText(text = '') {
  const raw = String(text || '').trim();
  if (!raw) return null;

  // Collapse spoken digit groups / dashes / spaces e.g. "98765 43210" or "+91 98765-43210"
  const compact = raw.replace(/(?<=\d)[\s-]+(?=\d)/g, '');
  const matches = compact.match(/(?:\+?91)?([6-9]\d{9})\b/g);
  if (matches && matches.length > 0) {
    const digits = matches[matches.length - 1].replace(/\D/g, '').slice(-10);
    if (/^[6-9]\d{9}$/.test(digits)) {
      return digits;
    }
  }
  return null;
}

export function extractAddressFromText(text = '', { expectingAddress = false } = {}) {
  const raw = String(text || '').trim();
  if (!raw) return null;

  const explicitPatterns = [
    /(?:my\s+)?(?:delivery\s+)?address\s*(?:is|:)\s*(.+?)(?:\s*(?:\.\s*(?:my|pay|i\s+want|payment|cash|upi|card)|$))/i,
    /(?:deliver(?:\s+it)?\s+to|send(?:\s+it)?\s+to|drop(?:\s+it)?\s+(?:at|to))\s+(.+?)(?:\s*(?:\.\s*(?:my|pay|payment|cash|upi|card)|$))/i,
  ];

  for (const rx of explicitPatterns) {
    const m = raw.match(rx);
    if (m && m[1]) {
      let addr = m[1].trim().replace(/[.?!]+$/, '').trim();
      // Ignore pure questions like "my address" / "saved address"
      if (addr.length >= 4 && !/^(my\s+saved\s+address|saved\s+address|address|checkout|payment)$/i.test(addr)) {
        return addr;
      }
    }
  }

  // If the assistant explicitly just asked for delivery address and customer answered directly
  if (
    expectingAddress &&
    raw.length >= 5 &&
    !/\b(cash|upi|card|yes|no|cancel|back|menu|cart|checkout)\b/i.test(raw) &&
    !/^[+\d\s-]+$/.test(raw)
  ) {
    return raw.replace(/[.?!]+$/, '').trim();
  }

  return null;
}

export function extractPaymentMethodFromText(text = '', { expectingPayment = false } = {}) {
  const lower = String(text || '').toLowerCase().trim();
  if (!lower) return null;

  if (
    /\b(cash\s+on\s+delivery|pay\s+(?:by|with|via|in)\s+cash|cash\s+payment|prefer\s+cash|select\s+cash|choose\s+cash|cod)\b/i.test(lower) ||
    /^(?:cash|cod)[!.\s]*$/i.test(lower)
  ) {
    return 'COD';
  }
  if (
    /\b(pay\s+(?:by|with|via)\s+upi|upi\s+payment|prefer\s+upi|select\s+upi|choose\s+upi|gpay|google\s*pay|phone\s*pe|paytm)\b/i.test(lower) ||
    /^(?:upi)[!.\s]*$/i.test(lower)
  ) {
    return 'UPI';
  }
  if (
    /\b(credit\s*card|debit\s*card|pay\s+(?:by|with|via)\s+card|card\s+payment|prefer\s+card|select\s+card|choose\s+card)\b/i.test(lower) ||
    /^(?:card)[!.\s]*$/i.test(lower)
  ) {
    return 'Card';
  }

  if (expectingPayment) {
    const norm = normalizePaymentMethod(lower);
    if (norm) return norm;
  }

  return null;
}

export function extractCheckoutDetailsFromUtterance(text = '', { lastAgentMessage = '' } = {}) {
  const agentLower = String(lastAgentMessage || '').toLowerCase();
  const expectingName = /\b(your\s+name|full\s+name|may\s+i\s+know\s+your\s+name|tell\s+me\s+your\s+name)\b/i.test(agentLower);
  const expectingAddress = /\b(delivery\s+address|where\s+should\s+we\s+deliver|your\s+address|enter\s+(?:your\s+)?address)\b/i.test(agentLower);
  const expectingPayment = /\b(payment\s+method|how\s+would\s+you\s+like\s+to\s+pay|cash|upi|card)\b/i.test(agentLower);

  const extracted = {};

  const phone = extractPhoneFromText(text);
  if (phone) extracted.phone = phone;

  const paymentMethod = extractPaymentMethodFromText(text, { expectingPayment });
  if (paymentMethod) extracted.paymentMethod = paymentMethod;

  const address = extractAddressFromText(text, { expectingAddress });
  if (address) extracted.address = address;

  const name = extractCustomerNameFromText(text, { expectingName });
  if (name) extracted.name = name;

  return extracted;
}
