const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { server } = require('../src/server');
const { resetDatabase } = require('../src/db');

let baseUrl;

before(async () => {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise((resolve) => server.close(resolve));
});

beforeEach(() => resetDatabase());

async function request(path, options = {}) {
  const response = await fetch(`${baseUrl}${path}`, options);
  const body = await response.json();
  return { response, body };
}

async function login(username = 'alice', password = 'password123') {
  const { response, body } = await request('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password })
  });
  return { response, body, cookie: response.headers.get('set-cookie').split(';')[0] };
}

test('serves the banking UI', async () => {
  const response = await fetch(baseUrl);
  assert.equal(response.status, 200);
  assert.match(await response.text(), /VulnBank/);
});

test('logs in with a demo account', async () => {
  const { response, body } = await login();
  assert.equal(response.status, 200);
  assert.ok(body.session);
  assert.equal(body.user.username, 'alice');
  assert.equal(body.user.balance, 250000);
});

test('requires login for the database view', async () => {
  const { response } = await request('/api/demo/database');
  assert.equal(response.status, 401);
});

test('limits the database view to demo columns', async () => {
  const { cookie } = await login();
  const { response, body } = await request('/api/demo/database', { headers: { Cookie: cookie } });
  assert.equal(response.status, 200);
  assert.deepEqual(Object.keys(body.snapshot), ['users', 'transactions']);
  assert.deepEqual(Object.keys(body.snapshot.users[0]), ['id', 'username', 'balance']);
  assert.deepEqual(Object.keys(body.snapshot.transactions[0]), ['from_user_id', 'to_user_id', 'amount', 'status']);
});

test('records a transfer and updates both balances', async () => {
  const { cookie } = await login();
  const transfer = await request('/api/transfers', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: cookie },
    body: JSON.stringify({ toUserId: 2, amount: 1000, currency: 'JPY', memo: 'demo transfer' })
  });
  assert.equal(transfer.response.status, 201);
  const snapshot = await request('/api/demo/database', { headers: { Cookie: cookie } });
  const alice = snapshot.body.snapshot.users.find((user) => user.username === 'alice');
  const bob = snapshot.body.snapshot.users.find((user) => user.username === 'bob');
  assert.equal(alice.balance, 249000);
  assert.equal(bob.balance, 81000);
  assert.equal(snapshot.body.snapshot.transactions.at(-1).amount, 1000);
});
