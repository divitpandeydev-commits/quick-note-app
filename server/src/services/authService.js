import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { ApiError, conflict, unauthorized } from '../errors.js';

const hashToken = (t) => createHash('sha256').update(t).digest('hex');
const publicUser = (u) => ({ id: u.id, name: u.name, email: u.email, createdAt: u.createdAt });

export function createAuthService(repo, config) {
  async function issueTokens(user) {
    const jti = randomUUID();
    const accessToken = jwt.sign(
      { sub: user.id, email: user.email, type: 'access' },
      config.jwtSecret, { expiresIn: config.accessTokenTtlSec, jwtid: jti },
    );
    const refreshToken = randomBytes(48).toString('base64url');
    const now = Date.now();
    await repo.saveRefreshToken({
      tokenHash: hashToken(refreshToken), userId: user.id,
      expiresAt: now + config.refreshTokenTtlDays * 24 * 3600 * 1000,
      revokedAt: null, createdAt: now,
    });
    return { accessToken, refreshToken, tokenType: 'Bearer', expiresIn: config.accessTokenTtlSec };
  }

  return {
    async register({ name, email, password }) {
      const passwordHash = await bcrypt.hash(password, config.bcryptRounds);
      const user = await repo.createUser({ name, email, passwordHash });
      if (!user) throw conflict('EMAIL_TAKEN', 'An account with this email already exists.');
      return { user: publicUser(user), ...(await issueTokens(user)) };
    },
    async login({ email, password }) {
      const user = await repo.findUserByEmail(email);
      // Compare against a dummy hash too, so unknown emails take the same path.
      const ok = await bcrypt.compare(password, user?.passwordHash
        || '$2a$12$invalidinvalidinvalidinvalidinvalidinvalidinvalidinv');
      if (!user || !ok) throw unauthorized('Invalid email or password.');
      return { user: publicUser(user), ...(await issueTokens(user)) };
    },
    // Refresh-token rotation: every use revokes the presented token and issues a new pair.
    // Presenting an already-revoked token is treated as theft: all of the user's
    // refresh tokens are revoked and the user must log in again.
    async refresh(refreshToken) {
      if (typeof refreshToken !== 'string' || !refreshToken) throw unauthorized('Refresh token required.');
      const rec = await repo.findRefreshToken(hashToken(refreshToken));
      if (!rec) throw unauthorized('Invalid refresh token.');
      if (rec.revokedAt) {
        await repo.revokeAllRefreshTokens(rec.userId);
        throw unauthorized('Refresh token reuse detected. Please log in again.');
      }
      if (rec.expiresAt <= Date.now()) throw unauthorized('Refresh token expired. Please log in again.');
      const user = await repo.findUserById(rec.userId);
      if (!user) throw unauthorized('Invalid refresh token.');
      // Conditional revoke is the claim: false means a concurrent rotation
      // already consumed this token — reuse, so revoke all sessions.
      const claimed = await repo.revokeRefreshToken(rec.tokenHash);
      if (!claimed) {
        await repo.revokeAllRefreshTokens(rec.userId);
        throw unauthorized('Refresh token reuse detected. Please log in again.');
      }
      return { user: publicUser(user), ...(await issueTokens(user)) };
    },
    async logout(user, { refreshToken } = {}) {
      if (user.jti) await repo.denyAccessToken(user.jti, user.exp * 1000);
      if (typeof refreshToken === 'string' && refreshToken) {
        const rec = await repo.findRefreshToken(hashToken(refreshToken));
        if (rec && rec.userId === user.id) await repo.revokeRefreshToken(rec.tokenHash);
      }
      return { loggedOut: true };
    },
    async me(userId) {
      const user = await repo.findUserById(userId);
      if (!user) throw unauthorized('Account no longer exists.');
      return publicUser(user);
    },
    // Used by the auth middleware.
    async verifyAccessToken(token) {
      let payload;
      try { payload = jwt.verify(token, config.jwtSecret); }
      catch { throw unauthorized('Invalid or expired access token.'); }
      if (payload.type !== 'access') throw unauthorized('Invalid or expired access token.');
      if (payload.jti && await repo.isAccessTokenDenied(payload.jti)) {
        throw unauthorized('Session has been logged out.');
      }
      return { id: payload.sub, email: payload.email, jti: payload.jti, exp: payload.exp };
    },
  };
}
export { ApiError };
