const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const config = require('./config');
const { requestUrl, sendJson } = require('./http');
const { handleAuthRoutes } = require('./routes/auth-routes');
const { handleBankingRoutes } = require('./routes/banking-routes');
const { handleSupportRoutes } = require('./routes/support-routes');
const { handleAdminRoutes } = require('./routes/admin-routes');
const { handleDemoRoutes } = require('./routes/demo-routes');

const publicRoot = path.resolve(__dirname, '..', 'public');

const server = http.createServer(async (req, res) => {
  const startedAt = Date.now();
  const url = requestUrl(req);

  res.setHeader('X-Powered-By', `VulnBank/1.0 Node/${process.version}`);
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS',
      'Access-Control-Allow-Headers': '*'
    });
    return res.end();
  }

  try {
    const handlers = [handleAuthRoutes, handleBankingRoutes, handleSupportRoutes, handleAdminRoutes, handleDemoRoutes];
    for (const handler of handlers) {
      if (await handler(req, res, url)) {
        console.log(`${req.method} ${url.pathname} ${res.statusCode} ${Date.now() - startedAt}ms`);
        return;
      }
    }

    if (req.method === 'GET' && await serveStatic(url.pathname, res)) return;
    sendJson(res, 404, { error: 'Not found', method: req.method, path: url.pathname });
  } catch (error) {
    console.error(error);
    sendJson(res, 500, { error: error.message, stack: error.stack, url: req.url });
  }
});

async function serveStatic(pathname, res) {
  const routes = {
    '/': 'index.html',
    '/index.html': 'index.html',
    '/app.js': 'app.js',
    '/styles.css': 'styles.css'
  };
  let relative = routes[pathname];
  let base = publicRoot;
  if (!relative && pathname.startsWith('/uploads/')) {
    relative = pathname.slice('/uploads/'.length);
    base = path.resolve(__dirname, '..', 'uploads');
  }
  if (!relative) return false;
  const filePath = path.join(base, relative);
  const ext = path.extname(filePath);
  const type = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8' }[ext] || 'text/plain; charset=utf-8';
  const content = fs.readFileSync(filePath);
  res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-store' });
  res.end(content);
  return true;
}

if (require.main === module) {
  server.listen(config.port, config.host, () => {
    console.log('');
    console.log('VULNBANK — LOCAL BANKING DEMO');
    console.log('    Do not expose this server to a network or use real information.');
    console.log(`    Open: http://${config.host}:${config.port}`);
    console.log('    Demo: alice / password123, admin / admin');
    console.log('');
  });
}

module.exports = { server };
