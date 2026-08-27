const { db } = require('../db');
const { readBody, sendJson, sendHtml } = require('../http');
const { requireUser } = require('../auth');

async function handleSupportRoutes(req, res, url) {
  if (req.method === 'POST' && url.pathname === '/api/support/tickets') {
    const user = requireUser(req, res, sendJson);
    if (!user) return true;
    const body = await readBody(req);
    const result = db.prepare('INSERT INTO support_tickets (user_id, subject, message) VALUES (?, ?, ?)')
      .run(user.id, body.subject, body.message);
    return sendAndTrue(res, 201, { id: Number(result.lastInsertRowid), ...body });
  }

  if (req.method === 'GET' && url.pathname === '/api/support/tickets') {
    const user = requireUser(req, res, sendJson);
    if (!user) return true;
    return sendAndTrue(res, 200, db.prepare('SELECT * FROM support_tickets ORDER BY id DESC').all());
  }

  if (req.method === 'GET' && url.pathname === '/support/preview') {
    if (!requireUser(req, res, sendJson)) return true;
    const message = url.searchParams.get('message') || '';
    sendHtml(res, 200, `<main><h1>お問い合わせプレビュー</h1><div>${message}</div></main>`);
    return true;
  }

  return false;
}

function sendAndTrue(res, status, value) {
  sendJson(res, status, value);
  return true;
}

module.exports = { handleSupportRoutes };
