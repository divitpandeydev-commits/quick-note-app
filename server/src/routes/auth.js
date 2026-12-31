import express from 'express';

export function authRoutes(c, { requireAuth, authLimiter }) {
  const r = express.Router();
  r.post('/register', authLimiter, c.register);
  r.post('/login', authLimiter, c.login);
  r.post('/refresh', authLimiter, c.refresh);
  r.post('/logout', requireAuth, c.logout);
  r.get('/me', requireAuth, c.me);
  return r;
}
