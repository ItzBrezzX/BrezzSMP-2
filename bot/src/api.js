import express from 'express';
import helmet from 'helmet';
import { createReport, getPublicReport, listPublicReports } from './reportManager.js';
import { createOrder, prepareOrder } from './orderManager.js';

export function createApi(client, config) {
  const app = express();
  const rateBuckets = new Map();
  app.disable('x-powered-by');
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
  app.use((req, res, next) => {
    const origin = req.get('origin');
    if (origin && origin !== config.websiteOrigin) return res.status(403).json({ ok: false, error: 'Origin not allowed.' });
    if (origin) {
      res.set('Access-Control-Allow-Origin', config.websiteOrigin);
      res.set('Vary', 'Origin');
      res.set('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      res.set('Access-Control-Allow-Headers', 'Content-Type');
    }
    if (req.method === 'OPTIONS') return res.sendStatus(204);
    next();
  });
  app.use(express.json({ limit: '12kb', strict: true }));
  app.get('/api/health', (_req, res) => res.json({ ok: true, ready: Boolean(client.isReady?.()), service: 'brezzsmp-api', timestamp: new Date().toISOString() }));
  app.use('/api', (req, res, next) => {
    if (req.path === '/health' || client.isReady?.()) return next();
    return res.status(503).json({ ok: false, error: 'Discord bot is not ready yet.' });
  });
  app.get('/api/reports', async (_req, res) => {
    try { const reports = await listPublicReports(client, config); res.set('Cache-Control', 'no-store').json({ ok: true, reports, count: reports.length, updatedAt: new Date().toISOString() }); }
    catch { res.status(503).json({ ok: false, error: 'Report service temporarily unavailable.' }); }
  });
  app.get('/api/reports/:ticketId', async (req, res) => {
    if (!/^BRZ-[A-Z0-9]{5}$/.test(req.params.ticketId)) return res.status(400).json({ ok: false, error: 'Invalid ticket ID.' });
    try {
      const report = await getPublicReport(client, config, req.params.ticketId);
      if (!report) return res.status(404).json({ ok: false, error: 'Ticket not found or expired.' });
      res.set('Cache-Control', 'no-store').json({ ok: true, report });
    } catch { res.status(503).json({ ok: false, error: 'Report service temporarily unavailable.' }); }
  });
  const rateLimit = (req, res, next) => {
    const now = Date.now();
    const key = req.ip || req.socket.remoteAddress || 'unknown';
    const bucket = (rateBuckets.get(key) || []).filter((time) => now - time < config.rateLimitWindowMs);
    if (bucket.length >= config.rateLimitMaxReports) return res.status(429).json({ ok: false, error: 'Terlalu banyak permintaan. Coba lagi nanti.' });
    bucket.push(now); rateBuckets.set(key, bucket); next();
  };
  app.post('/api/reports', rateLimit, async (req, res) => {
    try {
      const result = await createReport(client, config, req.body);
      res.status(201).set('Cache-Control', 'no-store').json({ ok: true, ticketId: result.ticketId, status: result.status, createdAt: result.createdAt });
    } catch (error) { res.status(error.statusCode || (error.code || error.status ? 503 : 400)).json({ ok: false, error: error.statusCode || error.code || error.status ? 'Discord service temporarily unavailable.' : (error.message || 'Invalid report.') }); }
  });
  app.post('/api/orders/prepare', rateLimit, async (req, res) => {
    try { const result = prepareOrder(req.body); res.status(201).set('Cache-Control', 'no-store').json({ ok: true, ...result }); }
    catch (error) { res.status(400).json({ ok: false, error: error.message || 'Invalid order.' }); }
  });
  app.post('/api/orders', rateLimit, async (req, res) => {
    try {
      const result = await createOrder(client, config, req.body);
      res.status(201).set('Cache-Control', 'no-store').json({ ok: true, orderId: result.orderId, status: result.status, message: 'Pesanan diteruskan untuk verifikasi staff.' });
    } catch (error) { res.status(error.statusCode || (error.code || error.status ? 503 : 400)).json({ ok: false, error: error.statusCode || error.code || error.status ? 'Discord service temporarily unavailable.' : (error.message || 'Invalid order.') }); }
  });
  app.use((error, _req, res, _next) => {
    if (error?.type === 'entity.too.large') return res.status(413).json({ ok: false, error: 'Payload terlalu besar.' });
    if (error instanceof SyntaxError) return res.status(400).json({ ok: false, error: 'JSON tidak valid.' });
    res.status(500).json({ ok: false, error: 'Internal server error.' });
  });
  return app;
}
