import { DepositRequest, WithdrawalRequest, UserRegistration } from '../types';
import { formatWhatsAppNumber } from '../utils/whatsapp';

export interface WhatsAppSendResult {
  success: boolean;
  message?: string;
  via?: 'proxy' | 'direct-callmebot' | 'direct-webhook';
}

export interface WhatsAppSendConfig {
  phone?: string;
  apiKey?: string;
  webhookUrl?: string;
}

export function formatDepositWhatsAppMessage(dep: DepositRequest): string {
  const formattedDate = new Date(dep.date).toLocaleString('bn-BD', { timeZone: 'Asia/Dhaka' });
  return `💰 *নতুন ডিপোজিট অনুরোধ (11XBDT)*
----------------------------------
🆔 *রিকোয়েস্ট আইডি:* ${dep.id}
👤 *ইউজারনেম:* ${dep.username}
🎟️ *রেফারেল কোড:* ${dep.referralCode || 'নেই'}
💵 *পরিমাণ:* ৳${dep.amount}
💳 *পেমেন্ট মাধ্যম:* ${dep.paymentMethod}
📱 *সেন্ডার নাম্বার:* ${dep.senderNumber}
🧾 *TrxID:* ${dep.transactionId || 'N/A'}
⏰ *সময়:* ${formattedDate}
----------------------------------
(11XBDT গেমিং পোর্টাল থেকে প্রেরিত)`;
}

export function formatWithdrawalWhatsAppMessage(wd: WithdrawalRequest): string {
  const formattedDate = new Date(wd.date).toLocaleString('bn-BD', { timeZone: 'Asia/Dhaka' });
  return `💸 *নতুন উত্তোলন (উইথড্র) অনুরোধ (11XBDT)*
----------------------------------
🆔 *রিকোয়েস্ট আইডি:* ${wd.id}
👤 *ইউজারনেম:* ${wd.username}
🎟️ *রেফারেল কোড:* ${wd.referralCode || 'নেই'}
💵 *পরিমাণ:* ৳${wd.amount}
💳 *পেমেন্ট মাধ্যম:* ${wd.paymentMethod}
📱 *রিসিভিং নাম্বার:* ${wd.receivingNumber}
⏰ *সময়:* ${formattedDate}
----------------------------------
(11XBDT গেমিং পোর্টাল থেকে প্রেরিত)`;
}

export function formatRegistrationWhatsAppMessage(reg: UserRegistration): string {
  const formattedDate = new Date(reg.date).toLocaleString('bn-BD', { timeZone: 'Asia/Dhaka' });
  return `🌟 *নতুন রেজিস্ট্রেশন অনুরোধ (11XBDT)*
----------------------------------
🆔 *রেজিস্ট্রেশন আইডি:* ${reg.id}
👤 *ইউজারনেম:* ${reg.username}
📱 *মোবাইল নম্বর:* ${reg.mobile}
🔑 *পাসওয়ার্ড:* ${reg.password ? reg.password : 'সুরক্ষিত (Encrypted)'}
🎟️ *রেফারেল কোড:* ${reg.referralCode || 'নেই'}
⏰ *সময়:* ${formattedDate}
----------------------------------
(11XBDT গেমিং পোর্টাল থেকে প্রেরিত)`;
}

/**
 * Send automatic background WhatsApp notification via CallMeBot API or custom Webhook.
 * Routes through /__whatsapp_send server/worker proxy when available to avoid browser CORS errors,
 * with automatic direct no-cors fallback for static deployments.
 */
export async function sendWhatsAppNotification(
  text: string,
  config?: WhatsAppSendConfig,
  meta?: { event?: 'deposit' | 'withdrawal' | 'registration' | 'test'; payload?: Record<string, unknown> }
): Promise<WhatsAppSendResult> {
  const rawPhone = (config?.phone || '').trim();
  const formattedPhone = rawPhone ? formatWhatsAppNumber(rawPhone) : '';
  const apiKey = (config?.apiKey || '').trim();
  const webhookUrl = (config?.webhookUrl || '').trim();

  if (!formattedPhone && !webhookUrl) {
    return {
      success: false,
      message: 'অ্যাডমিন WhatsApp নম্বর কনফিগার করা নেই',
    };
  }

  if (!apiKey && !webhookUrl) {
    return {
      success: false,
      message: 'অটো ব্যাকগ্রাউন্ড WhatsApp মেসেজের জন্য CallMeBot API Key অথবা Webhook URL দিন',
    };
  }

  // 1. Try local server / Cloudflare Worker proxy (returns real API status without CORS issues)
  try {
    const proxyRes = await fetch('/__whatsapp_send', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        phone: formattedPhone,
        apiKey,
        webhookUrl,
        text,
        event: meta?.event || 'notification',
        data: meta?.payload || {},
      }),
    });

    const ct = proxyRes.headers.get('content-type') || '';
    if (ct.includes('application/json')) {
      const json = (await proxyRes.json()) as { success?: boolean; message?: string };
      if (proxyRes.ok && json.success) {
        return { success: true, message: json.message || 'WhatsApp মেসেজ পাঠানো হয়েছে', via: 'proxy' };
      }
      if (proxyRes.status >= 400 && proxyRes.status < 500 && json.message) {
        return { success: false, message: json.message };
      }
      if (json.message) {
        return { success: false, message: json.message };
      }
    }
  } catch {
    // Proxy not present on static host — continue to direct client fallback
  }

  // 2. Fallback: Custom Webhook direct POST
  if (webhookUrl) {
    try {
      await fetch(webhookUrl, {
        method: 'POST',
        mode: 'no-cors',
        headers: {
          'Content-Type': 'text/plain;charset=utf-8',
        },
        body: JSON.stringify({
          phone: formattedPhone,
          to: formattedPhone,
          text,
          message: text,
          body: text,
          event: meta?.event || 'notification',
          data: meta?.payload || {},
        }),
      });
      return { success: true, via: 'direct-webhook' };
    } catch (err: any) {
      if (!apiKey) {
        return {
          success: false,
          message: err?.message || 'WhatsApp Webhook-এ মেসেজ পাঠানো যায়নি',
        };
      }
    }
  }

  // 3. Fallback: CallMeBot GET request with no-cors
  if (apiKey && formattedPhone) {
    try {
      const phoneWithPlus = formattedPhone.startsWith('+') ? formattedPhone : `+${formattedPhone}`;
      const callMeBotUrl = `https://api.callmebot.com/whatsapp.php?phone=${encodeURIComponent(
        phoneWithPlus
      )}&text=${encodeURIComponent(text)}&apikey=${encodeURIComponent(apiKey)}`;

      await fetch(callMeBotUrl, {
        method: 'GET',
        mode: 'no-cors',
      });
      return { success: true, via: 'direct-callmebot' };
    } catch (err: any) {
      return {
        success: false,
        message: err?.message || 'CallMeBot API-তে সংযোগ করা যায়নি',
      };
    }
  }

  return {
    success: false,
    message: 'WhatsApp নোটিফিকেশন পাঠানো সম্ভব হয়নি',
  };
}
