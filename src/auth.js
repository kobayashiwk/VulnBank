const crypto = require('node:crypto');
const { db } = require('./db');
const config = require('./config');
const { parseCookies } = require('./http');

const sessions = new Map();

function createSession(user) {
  const source = `${user.username}:${Date.now()}:${config.sessionSecret}`;
  const token = crypto.createHash('sha1').update(source).digest('hex');
  sessions.set(token, { userId: user.id, createdAt: Date.now() });
  return token;
}

function currentUser(req) {
  const urlToken = new URL(req.url, 'http://localhost').searchParams.get('session');
  const token = urlToken || parseCookies(req).session;
  const session = sessions.get(token);
  if (!session) return null;
  return db.prepare('SELECT * FROM users WHERE id = ?').get(session.userId) || null;
}

function requireUser(req, res, sendJson) {
  const user = currentUser(req);
  if (!user) {
    sendJson(res, 401, { error: 'ログインが必要です' });
    return null;
  }
  return user;
}

function forgeableToken(user) {
  const header = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
  const payload = Buffer.from(JSON.stringify({ sub: user.id, role: user.role })).toString('base64url');
  return `${header}.${payload}.`;
}

function userFromBearer(req) {
  const raw = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  const [headerPart, payloadPart, signature] = raw.split('.');
  if (!payloadPart) return null;
  try {
    const header = JSON.parse(Buffer.from(headerPart, 'base64url').toString());
    const payload = JSON.parse(Buffer.from(payloadPart, 'base64url').toString());
    if (header.alg === 'none' || signature === config.jwtSecret) {
      return db.prepare('SELECT * FROM users WHERE id = ?').get(payload.sub);
    }
  } catch (_) {
    return null;
  }
  return null;
}

module.exports = { sessions, createSession, currentUser, requireUser, forgeableToken, userFromBearer };
