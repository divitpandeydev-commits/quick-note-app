import { randomUUID } from 'node:crypto';
import { ApiError } from '../errors.js';

// Assigns X-Request-Id and logs one JSON line per request.
// Never logs bodies, headers, tokens or query strings (search terms stay private).
export function requestContext(req, res, next) {
  req.id = req.get('x-request-id')?.slice(0, 64) || randomUUID();
  res.set('X-Request-Id', req.id);
  const start = process.hrtime.bigint();
  res.on('finish', () => {
    if (process.env.NODE_ENV === 'test') return;
    const durationMs = Number(process.hrtime.bigint() - start) / 1e6;
    console.log(JSON.stringify({
      ts: new Date().toISOString(), requestId: req.id, method: req.method,
      path: req.path, status: res.statusCode, durationMs: Math.round(durationMs * 10) / 10,
      ...(req.user ? { userId: req.user.id } : {}),
    }));
  });
  next();
}

// Fixed-window rate limiter keyed by IP (in-memory; use a shared store if scaled out).
export function rateLimit({ windowMs, max }, code = 'RATE_LIMITED') {
  const hits = new Map();
  return (req, res, next) => {
    const now = Date.now();
    const key = req.ip || req.socket.remoteAddress || 'unknown';
    let rec = hits.get(key);
    if (!rec || rec.resetAt <= now) { rec = { count: 0, resetAt: now + windowMs }; hits.set(key, rec); }
    rec.count += 1;
    res.set('X-RateLimit-Limit', String(max));
    res.set('X-RateLimit-Remaining', String(Math.max(0, max - rec.count)));
    if (rec.count > max) {
      res.set('Retry-After', String(Math.ceil((rec.resetAt - now) / 1000)));
      return next(new ApiError(429, code, 'Too many requests. Please try again later.'));
    }
    return next();
  };
}

// Central error handler — the only place error responses are shaped.
export function errorHandler(err, req, res, next) { // eslint-disable-line no-unused-vars
  if (err instanceof ApiError) {
    return res.status(err.status).json({
      error: { code: err.code, message: err.message, ...(err.details !== undefined ? { details: err.details } : {}) },
    });
  }
  // Mongoose schema validation / unique-index violations surfacing through
  // the repository layer are client errors, not 500s.
  if (err.name === 'ValidationError' && err.errors) {
    return res.status(400).json({
      error: {
        code: 'VALIDATION_ERROR', message: 'Validation failed.',
        details: { fields: Object.values(err.errors).map((e) => ({ field: e.path, message: e.message })) },
      },
    });
  }
  if (err.code === 11000) {
    return res.status(409).json({
      error: { code: 'CONFLICT', message: 'A record with that unique value already exists.' },
    });
  }
  if (err.type === 'entity.too.large') {
    return res.status(413).json({ error: { code: 'PAYLOAD_TOO_LARGE', message: 'Request body is too large.' } });
  }
  if (err instanceof SyntaxError && 'body' in err) {
    return res.status(400).json({ error: { code: 'INVALID_JSON', message: 'Request body is not valid JSON.' } });
  }
  console.error(JSON.stringify({ ts: new Date().toISOString(), requestId: req.id, error: String(err?.stack || err) }));
  return res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Something went wrong. Please try again.' } });
}

export function notFoundHandler(req, res) {
  res.status(404).json({ error: { code: 'NOT_FOUND', message: `No route for ${req.method} ${req.path}.` } });
}
