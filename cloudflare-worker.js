/**
 * Self-Hosted Cloudflare Worker Entry for 11XBDT
 * ---------------------------------------------------------------------------
 * Serves the static Vite React SPA directly from Workers Static Assets (`env.ASSETS`)
 * and provides the WhatsApp notification relay (`/__whatsapp_send`) + health check.
 *
 * NOTE: Live game endpoints (`/api/games/*`) and multiplayer rooms (`/ws/arena`)
 * run on the Node.js server (`server.ts`). When deploying on Cloudflare with your
 * own domain, point your domain DNS / Cloudflare Tunnel / Origin to your Node.js
 * host so `/api/*` and `/ws/arena` are served directly by `server.ts`.
 */

const JSON_HEADERS = {
  'content-type': 'application/json; charset=utf-8',
  'cache-control': 'no-store, no-cache, must-revalidate',
};

function isSafeExternalHttpsUrl(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '0.0.0.0' ||
      host === '::1' ||
      host.endsWith('.local') ||
      /^10\./.test(host) ||
      /^192\.168\./.test(host) ||
      /^169\.254\./.test(host) ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

async function fetchStaticAsset(request, env, fallbackToIndex) {
  const targetReq = fallbackToIndex
    ? new Request(new URL('/index.html', request.url).toString(), {
        method: 'GET',
        headers: { accept: 'text/html' },
      })
    : request;

  if (env && env.ASSETS && typeof env.ASSETS.fetch === 'function') {
    return env.ASSETS.fetch(targetReq);
  }
  return new Response('Static asset binding (ASSETS) not configured.', { status: 404 });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;

    if (path === '/__proxy_health') {
      return new Response(
        JSON.stringify({ ok: true, selfHosted: true, proxied: false }),
        { status: 200, headers: JSON_HEADERS }
      );
    }

    if (path === '/__whatsapp_send' && request.method.toUpperCase() === 'POST') {
      const jsonResp = (payload, status = 200) =>
        new Response(JSON.stringify(payload), { status, headers: JSON_HEADERS });

      try {
        const body = await request.json().catch(() => ({}));
        const cleanDigits = String(body.phone || '').replace(/\D/g, '');
        const apiKey = String(body.apiKey || '').trim();
        const webhookUrl = String(body.webhookUrl || '').trim();
        const text = String(body.text || '').trim().slice(0, 4000);

        if (!text) {
          return jsonResp({ success: false, message: 'মেসেজের লেখা খালি থাকতে পারবে না' }, 400);
        }

        if (webhookUrl) {
          if (!isSafeExternalHttpsUrl(webhookUrl)) {
            return jsonResp(
              { success: false, message: 'Webhook URL অবশ্যই একটি বৈধ পাবলিক HTTPS লিংক হতে হবে' },
              400
            );
          }
          const whRes = await fetch(webhookUrl, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
              phone: cleanDigits,
              to: cleanDigits,
              text,
              message: text,
              body: text,
              event: body.event || 'notification',
              data: body.data || {},
            }),
          });
          if (!whRes.ok) {
            return jsonResp(
              { success: false, message: `Webhook সার্ভার থেকে ত্রুটি এসেছে (${whRes.status})` },
              502
            );
          }
          return jsonResp({ success: true, message: 'WhatsApp Webhook-এ মেসেজ পাঠানো হয়েছে!' });
        }

        if (!cleanDigits || cleanDigits.length < 7 || cleanDigits.length > 16) {
          return jsonResp({ success: false, message: 'সঠিক অ্যাডমিন WhatsApp নম্বর দিন' }, 400);
        }
        if (!apiKey) {
          return jsonResp(
            {
              success: false,
              message: 'অটো WhatsApp মেসেজের জন্য CallMeBot API Key অথবা Webhook URL দিন',
            },
            400
          );
        }

        const phoneWithPlus = `+${cleanDigits}`;
        const callMeBotUrl = `https://api.callmebot.com/whatsapp.php?phone=${encodeURIComponent(
          phoneWithPlus
        )}&text=${encodeURIComponent(text)}&apikey=${encodeURIComponent(apiKey)}`;

        const cmRes = await fetch(callMeBotUrl, { method: 'GET' });
        const cmText = (await cmRes.text()).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

        if (!cmRes.ok || /(invalid|not registered|wrong apikey|error|paused|banned)/i.test(cmText)) {
          return jsonResp(
            {
              success: false,
              message: cmText ? `CallMeBot এরর: ${cmText.slice(0, 180)}` : 'CallMeBot API Key বা নম্বর সঠিক নয়',
            },
            400
          );
        }

        return jsonResp({ success: true, message: 'WhatsApp-এ মেসেজ সফলভাবে পাঠানো হয়েছে!' });
      } catch (err) {
        return jsonResp(
          { success: false, message: (err && err.message) || 'WhatsApp সার্ভারে সংযোগ করা যায়নি' },
          502
        );
      }
    }

    if (path.startsWith('/api/') || path.startsWith('/ws/')) {
      return new Response(
        JSON.stringify({
          ok: false,
          error:
            'Live game API (/api/*) and multiplayer WebSocket (/ws/arena) require routing traffic to your Node.js server (server.ts).',
        }),
        { status: 501, headers: JSON_HEADERS }
      );
    }

    const assetRes = await fetchStaticAsset(request, env, false);
    if (assetRes && assetRes.status !== 404) {
      return assetRes;
    }

    // SPA route fallback to /index.html
    return fetchStaticAsset(request, env, true);
  },
};
