import express, { type Request, type Response, type NextFunction } from 'express';
import compression from 'compression';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer, type ViteDevServer } from 'vite';
import { createGameEngineRouter } from './server/gameEngine.ts';
import { attachMultiplayerHub } from './server/multiplayerHub.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

const VITE_INTERNAL_PREFIXES = [
  '/@vite',
  '/@react-refresh',
  '/@fs',
  '/@id',
  '/__vite_ping',
  '/src/',
  '/node_modules/',
  '/manifest.webmanifest',
  '/firebase-applet-config.json',
];

const LOCAL_STATIC_ROOTS = [
  path.join(__dirname, 'dist'),
  path.join(__dirname, 'public'),
];

function isViteInternalRoute(req: Request): boolean {
  const reqPath = req.path;
  if (VITE_INTERNAL_PREFIXES.some((prefix) => reqPath.startsWith(prefix))) {
    return true;
  }
  const q = req.query as Record<string, unknown>;
  if (
    'import' in q ||
    'raw' in q ||
    'url' in q ||
    'inline' in q ||
    'worker' in q ||
    'sharedworker' in q ||
    'html-proxy' in q
  ) {
    return true;
  }
  return false;
}

function findLocalStaticFile(reqPath: string): string | null {
  if (!reqPath || reqPath === '/' || reqPath === '/index.html' || reqPath === '/sw.js') return null;
  const cleanRel = reqPath.replace(/^\/+/, '');
  if (
    cleanRel.startsWith('.') ||
    cleanRel.includes('/.') ||
    cleanRel.toLowerCase().endsWith('.php')
  ) {
    return null;
  }
  const roots = IS_PROD ? [LOCAL_STATIC_ROOTS[0]] : [LOCAL_STATIC_ROOTS[1]];
  for (const root of roots) {
    const resolved = path.resolve(root, cleanRel);
    if (!resolved.startsWith(root + path.sep)) continue;
    try {
      if (fs.existsSync(resolved) && fs.statSync(resolved).isFile()) {
        return resolved;
      }
    } catch {
      // Ignore fs errors
    }
  }
  return null;
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(compression({ threshold: 1024 }));

  let vite: ViteDevServer | null = null;
  if (!IS_PROD) {
    process.env.DISABLE_HMR = 'true';
    vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'custom',
    });
  }

  // Self-hosted authoritative game engine APIs (Crash, Slots, Roulette, Cards, Sports, etc.)
  app.use('/api/games', createGameEngineRouter());

  // Health check confirming standalone self-hosted mode (no external proxy)
  app.get('/__proxy_health', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.json({ proxied: false, selfHosted: true });
  });

  const isSafeExternalHttpsUrl = (rawUrl: string): boolean => {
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
  };

  // Server-side WhatsApp notification relay (CallMeBot / custom HTTPS webhook)
  app.post('/__whatsapp_send', express.json({ limit: '64kb' }), async (req: Request, res: Response) => {
    try {
      const body = (req.body || {}) as {
        phone?: string;
        apiKey?: string;
        webhookUrl?: string;
        text?: string;
        event?: string;
        data?: Record<string, unknown>;
      };

      const cleanDigits = String(body.phone || '').replace(/\D/g, '');
      const apiKey = String(body.apiKey || '').trim();
      const webhookUrl = String(body.webhookUrl || '').trim();
      const text = String(body.text || '').trim().slice(0, 4000);

      if (!text) {
        res.status(400).json({ success: false, message: 'মেসেজের লেখা খালি থাকতে পারবে না' });
        return;
      }

      if (webhookUrl) {
        if (!isSafeExternalHttpsUrl(webhookUrl)) {
          res.status(400).json({ success: false, message: 'Webhook URL অবশ্যই একটি বৈধ পাবলিক HTTPS লিংক হতে হবে' });
          return;
        }
        const whRes = await fetch(webhookUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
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
          res.status(502).json({
            success: false,
            message: `Webhook সার্ভার থেকে ত্রুটি এসেছে (${whRes.status})`,
          });
          return;
        }
        res.json({ success: true, message: 'WhatsApp Webhook-এ মেসেজ পাঠানো হয়েছে!' });
        return;
      }

      if (!cleanDigits || cleanDigits.length < 7 || cleanDigits.length > 16) {
        res.status(400).json({ success: false, message: 'সঠিক অ্যাডমিন WhatsApp নম্বর দিন' });
        return;
      }
      if (!apiKey) {
        res.status(400).json({
          success: false,
          message: 'অটো WhatsApp মেসেজের জন্য CallMeBot API Key অথবা Webhook URL দিন',
        });
        return;
      }

      const phoneWithPlus = `+${cleanDigits}`;
      const callMeBotUrl = `https://api.callmebot.com/whatsapp.php?phone=${encodeURIComponent(
        phoneWithPlus
      )}&text=${encodeURIComponent(text)}&apikey=${encodeURIComponent(apiKey)}`;

      const cmRes = await fetch(callMeBotUrl, { method: 'GET' });
      const cmText = (await cmRes.text()).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

      if (!cmRes.ok || /(invalid|not registered|wrong apikey|error|paused|banned)/i.test(cmText)) {
        res.status(400).json({
          success: false,
          message: cmText ? `CallMeBot এরর: ${cmText.slice(0, 180)}` : 'CallMeBot API Key বা নম্বর সঠিক নয়',
        });
        return;
      }

      res.json({ success: true, message: 'WhatsApp-এ মেসেজ সফলভাবে পাঠানো হয়েছে!' });
    } catch (err: any) {
      res.status(502).json({
        success: false,
        message: err?.message || 'WhatsApp সার্ভারে সংযোগ করা যায়নি',
      });
    }
  });

  // Self-destroying service worker cleanup so any old Workbox SW stops hijacking /
  const swKillSwitch = `
    self.addEventListener('install', function () { self.skipWaiting(); });
    self.addEventListener('activate', function (event) {
      event.waitUntil((async function () {
        try {
          var keys = await caches.keys();
          await Promise.all(keys.map(function (k) { return caches.delete(k); }));
        } catch (_) {}
        try { await self.registration.unregister(); } catch (_) {}
        try {
          var clients = await self.clients.matchAll({ type: 'window' });
          for (var i = 0; i < clients.length; i++) {
            clients[i].navigate(clients[i].url);
          }
        } catch (_) {}
      })());
    });
  `;

  app.get(['/sw.js', '/dev-dist/sw.js'], (_req: Request, res: Response) => {
    res
      .status(200)
      .setHeader('Content-Type', 'application/javascript; charset=utf-8')
      .setHeader('Service-Worker-Allowed', '/')
      .setHeader('Cache-Control', 'no-store, no-cache, must-revalidate')
      .setHeader('Clear-Site-Data', '"cache"')
      .send(swKillSwitch);
  });

  app.get('/registerSW.js', (_req: Request, res: Response) => {
    res
      .status(200)
      .setHeader('Content-Type', 'application/javascript; charset=utf-8')
      .setHeader('Cache-Control', 'no-store, no-cache, must-revalidate')
      .setHeader('Clear-Site-Data', '"cache"')
      .send('');
  });

  app.use(async (req: Request, res: Response, next: NextFunction) => {
    const reqPath = req.path;

    try {
      // 1. Vite dev internals (HMR disabled, modules, React transforms)
      if (!IS_PROD && vite && reqPath === '/@vite/client') {
        const transformed = await vite.transformRequest('/@vite/client');
        if (transformed?.code) {
          const safeCode = transformed.code
            .replace(
              'transport.connect(createHMRHandler(handleMessage));',
              '/* HMR WebSocket disabled */'
            )
            .replace(
              'throw new Error("send was called before connect");',
              'return;'
            )
            .replace(
              'throw new Error("invoke was called before connect");',
              'return;'
            );
          res
            .status(200)
            .setHeader('Content-Type', 'application/javascript; charset=utf-8')
            .send(safeCode);
          return;
        }
      }
      if (!IS_PROD && vite && isViteInternalRoute(req)) {
        return vite.middlewares(req, res, next);
      }

      // 2. Local static assets (dist/ or public/) — serves /assets/*, hashed bundles, icons
      const localFile = findLocalStaticFile(reqPath);
      if (localFile) {
        if (IS_PROD && reqPath.startsWith('/assets/') && /\.[a-f0-9]{8,}\./i.test(reqPath)) {
          res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        } else if (reqPath.startsWith('/assets/')) {
          res.setHeader('Cache-Control', 'public, max-age=3600');
        }
        return res.sendFile(localFile);
      }

      // 3. Standalone React SPA fallback for all page routes
      if (!IS_PROD && vite) {
        const templatePath = path.join(__dirname, 'index.html');
        let html = fs.readFileSync(templatePath, 'utf-8');
        html = await vite.transformIndexHtml(req.originalUrl, html);
        res
          .status(200)
          .setHeader('Content-Type', 'text/html')
          .setHeader('Cache-Control', 'no-store, no-cache, must-revalidate')
          .send(html);
        return;
      }
      const distIndex = path.join(__dirname, 'dist', 'index.html');
      if (fs.existsSync(distIndex)) {
        res
          .status(200)
          .setHeader('Content-Type', 'text/html')
          .setHeader('Cache-Control', 'no-store, no-cache, must-revalidate')
          .send(fs.readFileSync(distIndex, 'utf-8'));
        return;
      }

      next();
    } catch (err) {
      next(err);
    }
  });

  const httpServer = app.listen(PORT, '0.0.0.0', () => {
    console.log(`Self-hosted server running on http://0.0.0.0:${PORT} (prod=${IS_PROD})`);
  });
  httpServer.keepAliveTimeout = 65000;
  httpServer.headersTimeout = 66000;
  attachMultiplayerHub(httpServer);
}

void startServer();
