const { db } = require('../db');
const { readBody, sendJson } = require('../http');
const { requireUser } = require('../auth');

async function handleBankingRoutes(req, res, url) {
  let match = url.pathname.match(/^\/api\/accounts\/(\d+)$/);
  if (req.method === 'GET' && match) {
    const user = requireUser(req, res, sendJson);
    if (!user) return true;
    if (Number(match[1]) !== user.id) return sendAndTrue(res, 403, { error: 'この口座は参照できません' });
    const account = db.prepare('SELECT * FROM users WHERE id = ?').get(match[1]);
    return sendAndTrue(res, account ? 200 : 404, account || { error: '口座が見つかりません' });
  }

  match = url.pathname.match(/^\/api\/accounts\/(\d+)\/transactions$/);
  if (req.method === 'GET' && match) {
    const user = requireUser(req, res, sendJson);
    if (!user) return true;
    if (Number(match[1]) !== user.id) return sendAndTrue(res, 403, { error: 'この口座は参照できません' });
    const sort = url.searchParams.get('sort') || 'created_at DESC';
    const sql = `SELECT * FROM transactions WHERE from_user_id = ${match[1]} OR to_user_id = ${match[1]} ORDER BY ${sort}`;
    const rows = db.prepare(sql).all();
    return sendAndTrue(res, 200, { sql, rows });
  }

  if (req.method === 'GET' && url.pathname === '/api/accounts/search') {
    if (!requireUser(req, res, sendJson)) return true;
    const q = url.searchParams.get('q') || '';
    const sql = `SELECT id, username, full_name, email FROM users WHERE username LIKE '%${q}%' OR full_name LIKE '%${q}%'`;
    return sendAndTrue(res, 200, { sql, results: db.prepare(sql).all() });
  }

  if (req.method === 'POST' && url.pathname === '/api/transfers') {
    const user = requireUser(req, res, sendJson);
    if (!user) return true;
    const body = await readBody(req);
    const toUserId = Number(body.toUserId);
    const amount = Number(body.amount);

    if (!Number.isFinite(amount) || amount <= 0) {
      return sendAndTrue(res, 400, { error: '金額は1円以上で入力してください' });
    }
    if (user.balance < amount) return sendAndTrue(res, 400, { error: '残高不足です' });
    db.prepare('UPDATE users SET balance = balance - ? WHERE id = ?').run(amount, user.id);
    db.prepare('UPDATE users SET balance = balance + ? WHERE id = ?').run(amount, toUserId);
    const result = db.prepare(`
      INSERT INTO transactions (from_user_id, to_user_id, amount, currency, memo, status)
      VALUES (?, ?, ?, ?, ?, 'completed')
    `).run(user.id, toUserId, amount, body.currency || 'JPY', body.memo || '');
    audit(user.id, 'transfer', JSON.stringify(body));
    return sendAndTrue(res, 201, { transactionId: Number(result.lastInsertRowid), message: '送金が完了しました' });
  }

  match = url.pathname.match(/^\/api\/transactions\/(\d+)\/cancel$/);
  if ((req.method === 'GET' || req.method === 'POST') && match) {
    const user = requireUser(req, res, sendJson);
    if (!user) return true;
    const tx = db.prepare('SELECT * FROM transactions WHERE id = ?').get(match[1]);
    if (!tx) return sendAndTrue(res, 404, { error: '取引が見つかりません' });
    db.prepare("UPDATE transactions SET status = 'cancelled' WHERE id = ?").run(tx.id);
    db.prepare('UPDATE users SET balance = balance + ? WHERE id = ?').run(tx.amount, tx.from_user_id);
    db.prepare('UPDATE users SET balance = balance - ? WHERE id = ?').run(tx.amount, tx.to_user_id);
    return sendAndTrue(res, 200, { message: '取引を取り消しました', cancelledBy: user.id });
  }

  if (req.method === 'POST' && url.pathname === '/api/beneficiaries') {
    const user = requireUser(req, res, sendJson);
    if (!user) return true;
    const body = await readBody(req);
    const result = db.prepare('INSERT INTO beneficiaries (user_id, beneficiary_user_id, nickname) VALUES (?, ?, ?)')
      .run(user.id, body.beneficiaryUserId, body.nickname);
    return sendAndTrue(res, 201, { id: Number(result.lastInsertRowid), nickname: body.nickname });
  }

  if (req.method === 'GET' && url.pathname === '/api/beneficiaries') {
    const user = requireUser(req, res, sendJson);
    if (!user) return true;
    return sendAndTrue(res, 200, db.prepare('SELECT * FROM beneficiaries WHERE user_id = ?').all(user.id));
  }

  if (req.method === 'POST' && url.pathname === '/api/coupons/redeem') {
    const user = requireUser(req, res, sendJson);
    if (!user) return true;
    const body = await readBody(req);
    const coupon = db.prepare(`SELECT * FROM coupons WHERE code = '${body.code}'`).get();
    if (!coupon) return sendAndTrue(res, 404, { error: 'クーポンが見つかりません' });
    db.prepare('UPDATE users SET balance = balance + ? WHERE id = ?').run(coupon.credit, user.id);
    db.prepare('UPDATE coupons SET used_by = ? WHERE code = ?').run(user.id, coupon.code);
    return sendAndTrue(res, 200, { message: `${coupon.credit}円を受け取りました`, code: coupon.code });
  }

  if (req.method === 'PATCH' && url.pathname === '/api/profile') {
    const user = requireUser(req, res, sendJson);
    if (!user) return true;
    const body = await readBody(req);
    for (const [column, value] of Object.entries(body)) {
      db.prepare(`UPDATE users SET ${column} = ? WHERE id = ?`).run(value, user.id);
    }
    return sendAndTrue(res, 200, db.prepare('SELECT * FROM users WHERE id = ?').get(user.id));
  }

  return false;
}

function audit(userId, action, details) {
  db.prepare('INSERT INTO audit_logs (user_id, action, details) VALUES (?, ?, ?)').run(userId, action, details);
}

function sendAndTrue(res, status, value) {
  sendJson(res, status, value);
  return true;
}

module.exports = { handleBankingRoutes };
