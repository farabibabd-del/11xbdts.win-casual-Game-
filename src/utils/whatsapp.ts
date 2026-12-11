import { CONFIG } from '../config';

/**
 * Format phone number to international WhatsApp format (e.g., 88017XXXXXXXX)
 */
export function formatWhatsAppNumber(phone?: string): string {
  const raw = (phone || '').trim() || CONFIG.CONTACT_NUMBER || '8801700000000';
  // Remove non-digit characters
  let cleaned = raw.replace(/\D/g, '');
  if (cleaned.startsWith('00')) {
    cleaned = cleaned.slice(2);
  }
  // If starts with 01..., add Bangladesh country code 88
  if (cleaned.startsWith('01')) {
    cleaned = '88' + cleaned;
  }
  return cleaned || '8801700000000';
}

export function createWhatsAppUrl(targetPhone: string, message: string): string {
  const formattedPhone = formatWhatsAppNumber(targetPhone);
  const encodedText = encodeURIComponent(message);
  return `https://wa.me/${formattedPhone}?text=${encodedText}`;
}

export function openWhatsAppMessage(targetPhone: string, message: string) {
  const url = createWhatsAppUrl(targetPhone, message);
  window.open(url, '_blank', 'noopener,noreferrer');
}
