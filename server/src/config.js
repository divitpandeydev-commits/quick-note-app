function int(name, fallback) {
  const v = Number.parseInt(process.env[name] ?? '', 10);
  return Number.isFinite(v) && v > 0 ? v : fallback;
}
export function loadConfig(overrides = {}) {
  const env = process.env.NODE_ENV || 'development';
  const jwtSecret = overrides.jwtSecret || process.env.JWT_SECRET || '';
  if (env === 'production' && jwtSecret.length < 32) {
    throw new Error('JWT_SECRET must be set to at least 32 characters in production.');
  }
  return {
    env,
    port: overrides.port ?? int('PORT', 4000),
    jwtSecret: jwtSecret || 'dev-only-secret-change-me-please-32chars',
    jwtSecretIsDevDefault: !jwtSecret,
    accessTokenTtlSec: overrides.accessTokenTtlSec ?? int('ACCESS_TOKEN_TTL_SEC', 15 * 60),
    refreshTokenTtlDays: overrides.refreshTokenTtlDays ?? int('REFRESH_TOKEN_TTL_DAYS', 7),
    bcryptRounds: overrides.bcryptRounds ?? int('BCRYPT_ROUNDS', 12),
    mongodbUri: overrides.mongodbUri ?? process.env.MONGODB_URI ?? '',
    corsOrigins: overrides.corsOrigins
      ?? (process.env.CORS_ORIGINS || 'http://localhost:5173').split(',').map((s) => s.trim()).filter(Boolean),
    bodyLimit: overrides.bodyLimit ?? process.env.BODY_LIMIT ?? '1mb',
    rateLimit: overrides.rateLimit ?? { windowMs: int('RATE_LIMIT_WINDOW_MS', 60_000), max: int('RATE_LIMIT_MAX', 300) },
    authRateLimit: overrides.authRateLimit ?? { windowMs: int('AUTH_RATE_LIMIT_WINDOW_MS', 15 * 60_000), max: int('AUTH_RATE_LIMIT_MAX', 20) },
    // Client clocks may run slightly ahead; clientUpdatedAt is clamped to now + this skew.
    clockSkewMs: overrides.clockSkewMs ?? 5 * 60_000,
  };
}
