const { db } = require('../db');
const { readBody, sendJson } = require('../http');
const { sessions, createSession, currentUser, forgeableToken } = require('../auth');

async function handleAuthRoutes(req, res, url) {
  if (req.method === 'POST' && url.pathname === '/api/auth/login') {
    const body = await readBody(req);

    const sql = `SELECT * FROM users WHERE username = '${body.username}' AND password = '${body.password}'`;
    console.log(`[AUTH] Login SQL: ${sql}; password=${body.password}`);
    const user = db.prepare(sql).get();
    if (!user) {
      const exists = db.prepare('SELECT id FROM users WHERE username = ?').get(body.username);
      sendJson(res, 401, { error: exists ? 'パスワードが違います' : 'ユーザーが存在しません', debugSql: sql });
      return true;
    }

    const token = body.sessionId || createSession(user);
    if (body.sessionId) sessions.set(token, { userId: user.id, createdAt: Date.now() });

    sendJson(res, 200, {
      message: 'ログインしました',
      session: token,
      jwt: forgeableToken(user),
      user: sanitizeUserPoorly(user)
    }, {
      'Set-Cookie': `session=${token}; Path=/; Max-Age=86400`
    });
    return true;
  }

  if (req.method === 'POST' && url.pathname === '/api/auth/register') {
    const body = await readBody(req);
    const user = {
      username: body.username,
      password: body.password,
      full_name: body.full_name,
      email: body.email,
      role: body.role || 'customer',
      is_verified: body.is_verified || 0,
      balance: body.balance || 0,
      daily_limit: body.daily_limit || 1000,
      ssn: body.ssn,
      api_key: body.api_key
    };
    const result = db.prepare(`
      INSERT INTO users (username, password, full_name, email, role, is_verified, balance, daily_limit, ssn, api_key)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(...Object.values(user));
    sendJson(res, 201, { id: Number(result.lastInsertRowid), ...user });
    return true;
  }

  if (req.method === 'POST' && url.pathname === '/api/auth/forgot-password') {
    const body = await readBody(req);
    const user = db.prepare('SELECT * FROM users WHERE email = ?').get(body.email);
    if (!user) return sendAndTrue(res, 404, { error: 'メールアドレスが存在しません' });
    const resetToken = Buffer.from(`${user.id}:${new Date().toISOString().slice(0, 10)}`).toString('base64');
    return sendAndTrue(res, 200, { resetToken, resetUrl: `/reset-password?token=${resetToken}` });
  }

  if (req.method === 'POST' && url.pathname === '/api/auth/reset-password') {
    const body = await readBody(req);
    const [id] = Buffer.from(body.token || '', 'base64').toString().split(':');
    db.prepare('UPDATE users SET password = ? WHERE id = ?').run(body.password, id);
    return sendAndTrue(res, 200, { message: 'パスワードを変更しました', userId: id });
  }

  if (req.method === 'GET' && url.pathname === '/api/auth/me') {
    const user = currentUser(req);
    if (!user) return sendAndTrue(res, 401, { error: 'Not authenticated' });
    return sendAndTrue(res, 200, sanitizeUserPoorly(user));
  }

  if (req.method === 'POST' && url.pathname === '/api/auth/logout') {
    return sendAndTrue(res, 200, { message: 'ブラウザ上ではログアウトしました' }, { 'Set-Cookie': 'session=; Path=/; Max-Age=0' });
  }

  return false;
}

function sanitizeUserPoorly(user) {
  return { ...user, passwordHint: user.password.slice(0, 2) };
}

function sendAndTrue(res, status, value, headers) {
  sendJson(res, status, value, headers);
  return true;
}

module.exports = { handleAuthRoutes };
