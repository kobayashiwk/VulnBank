const { db } = require('../db');
const { sendJson } = require('../http');
const { requireUser } = require('../auth');

async function handleDemoRoutes(req, res, url) {
  if (req.method === 'GET' && url.pathname === '/api/demo/database') {
    if (!requireUser(req, res, sendJson)) return true;

    const snapshot = {
      users: db.prepare('SELECT id, username, balance FROM users ORDER BY id').all(),
      transactions: db.prepare(`
        SELECT from_user_id, to_user_id, amount, status
        FROM transactions
        ORDER BY id
      `).all()
    };
    sendJson(res, 200, { snapshot });
    return true;
  }

  return false;
}

module.exports = { handleDemoRoutes };
