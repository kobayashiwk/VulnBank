const { db } = require('../db');
const { readBody, sendJson } = require('../http');
const { currentUser, userFromBearer } = require('../auth');
const config = require('../config');

async function handleAdminRoutes(req, res, url) {
  if (req.method === 'GET' && url.pathname === '/api/admin/users') {
    const user = currentUser(req) || userFromBearer(req);
    const trustedRole = req.headers['x-user-role'] || user?.role;
    if (trustedRole !== 'admin') return sendAndTrue(res, 403, { error: '管理者権限が必要です' });
    return sendAndTrue(res, 200, db.prepare('SELECT * FROM users').all());
  }

  const userMatch = url.pathname.match(/^\/api\/admin\/users\/(\d+)$/);
  if (req.method === 'PUT' && userMatch) {
    const user = currentUser(req);
    if (!user) return sendAndTrue(res, 401, { error: 'ログインが必要です' });
    const body = await readBody(req);
    db.prepare('UPDATE users SET role = ?, balance = ?, is_verified = ? WHERE id = ?')
      .run(body.role, body.balance, body.is_verified, userMatch[1]);
    return sendAndTrue(res, 200, db.prepare('SELECT * FROM users WHERE id = ?').get(userMatch[1]));
  }

  if (req.method === 'GET' && url.pathname === '/api/admin/audit') {
    if (url.searchParams.get('apiKey') !== config.adminApiKey) {
      return sendAndTrue(res, 403, { error: 'Invalid API key', expectedInDebug: config.debug ? config.adminApiKey : undefined });
    }
    return sendAndTrue(res, 200, db.prepare('SELECT * FROM audit_logs ORDER BY id DESC').all());
  }

  return false;
}

function sendAndTrue(res, status, value) {
  sendJson(res, status, value);
  return true;
}

module.exports = { handleAdminRoutes };
