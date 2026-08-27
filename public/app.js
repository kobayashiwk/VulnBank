const state = {
  session: localStorage.getItem('vulnbank_session'),
  user: null,
  db: null,
  activeTable: 'users'
};

const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];

async function api(path, options = {}) {
  const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
  if (state.session) headers['X-Debug-Session'] = state.session;
  const response = await fetch(path, { ...options, headers, credentials: 'include' });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || `HTTP ${response.status}`);
  return data;
}

function formJson(form) {
  return Object.fromEntries(new FormData(form));
}

function money(value) {
  return new Intl.NumberFormat('ja-JP', { style: 'currency', currency: 'JPY', maximumFractionDigits: 2 }).format(value || 0);
}

function toast(message) {
  $('#notice').innerHTML = `<div class="toast">${message}</div>`;
  setTimeout(() => { $('#notice').innerHTML = ''; }, 3500);
}

async function login(username, password) {
  const data = await api('/api/auth/login', { method: 'POST', body: JSON.stringify({ username, password }) });
  state.session = data.session;
  state.user = data.user;
  localStorage.setItem('vulnbank_session', data.session);
  localStorage.setItem('vulnbank_jwt', data.jwt);
  console.log('Login completed');
  showApp();
  await refreshAll();
}

function showApp() {
  $('#login-view').classList.add('hidden');
  $('#app-view').classList.remove('hidden');
  const name = state.user?.full_name || state.user?.username || 'Customer';
  $('#greeting').textContent = `こんにちは、${name.split(' ')[0]}さん`;
  $('#avatar').textContent = name[0].toUpperCase();
}

async function refreshAll() {
  if (!state.user) return;
  state.user = await api('/api/auth/me');
  $('#balance').textContent = money(state.user.balance);
  $('#limit').textContent = money(state.user.daily_limit);
  $('#account-number').textContent = `•••• ${String(state.user.id).padStart(4, '0')}`;
  await Promise.all([loadTransactions(), loadBeneficiaries(), loadTickets(), loadDatabase()]);
}

async function loadTransactions() {
  const data = await api(`/api/accounts/${state.user.id}/transactions`);
  const rows = data.rows;
  let income = 0, expense = 0;
  rows.forEach((tx) => tx.to_user_id === state.user.id ? income += tx.amount : expense += tx.amount);
  $('#income').textContent = money(income);
  $('#expense').textContent = money(expense);
  $('#transaction-list').innerHTML = rows.length ? rows.slice(0, 8).map((tx) => {
    const incoming = tx.to_user_id === state.user.id;
    return `<div class="transaction-row"><span class="tx-icon">${incoming ? '↙' : '↗'}</span><div><strong>${tx.memo || '口座振替'}</strong><small>TX-${tx.id} · ${tx.created_at} · ${tx.status}</small></div><span class="tx-amount ${incoming ? 'in' : ''}">${incoming ? '+' : '-'}${money(tx.amount)}</span></div>`;
  }).join('') : '<div class="empty">取引はありません</div>';
}

async function loadBeneficiaries() {
  const rows = await api('/api/beneficiaries');
  $('#beneficiary-list').innerHTML = rows.length ? rows.map((row) => `<article><h4>${row.nickname}</h4><p>User ID: ${row.beneficiary_user_id}</p></article>`).join('') : '<div class="empty">登録はありません</div>';
}

async function loadTickets() {
  const rows = await api('/api/support/tickets');
  $('#ticket-list').innerHTML = rows.length ? rows.map((row) => `<article><h4>${row.subject}</h4><p>${row.message}</p><code>internal: ${row.internal_note}</code></article>`).join('') : '<div class="empty">チケットはありません</div>';
}

async function loadDatabase() {
  state.db = await api('/api/demo/database');
  $('#db-path').textContent = '口座残高と取引履歴';
  const tables = Object.keys(state.db.snapshot);
  $('#db-tabs').innerHTML = tables.map((name) => `<button data-table="${name}" class="${name === state.activeTable ? 'active' : ''}">${name} (${state.db.snapshot[name].length})</button>`).join('');
  $$('[data-table]').forEach((button) => button.onclick = () => { state.activeTable = button.dataset.table; renderTable(); });
  renderTable();
}

function renderTable() {
  const rows = state.db?.snapshot[state.activeTable] || [];
  const columns = rows.length ? Object.keys(rows[0]) : [];
  $('#active-table').textContent = state.activeTable;
  $('#row-count').textContent = `${rows.length} rows`;
  $('#db-table thead').innerHTML = `<tr>${columns.map((c) => `<th>${c}</th>`).join('')}</tr>`;
  $('#db-table tbody').innerHTML = rows.map((row) => `<tr>${columns.map((c) => `<td title="${row[c] ?? ''}">${row[c] ?? '<null>'}</td>`).join('')}</tr>`).join('');
  $$('[data-table]').forEach((button) => button.classList.toggle('active', button.dataset.table === state.activeTable));
}

function goTo(page) {
  const names = { home: 'ホーム', transfer: '振込・送金', beneficiaries: '振込先', support: 'サポート', database: 'DBライブビュー' };
  $$('.page').forEach((el) => el.classList.toggle('active', el.id === `page-${page}`));
  $$('.nav-item').forEach((el) => el.classList.toggle('active', el.dataset.page === page));
  $('#page-name').textContent = names[page];
}

$('#login-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const values = formJson(event.currentTarget);
  try { await login(values.username, values.password); }
  catch (error) {
    $('#login-error').innerHTML = error.message;
  }
});

$$('[data-login]').forEach((button) => button.onclick = () => {
  const [username, password] = button.dataset.login.split(':');
  $('#login-form [name=username]').value = username;
  $('#login-form [name=password]').value = password;
});

$$('.nav-item').forEach((button) => button.onclick = () => goTo(button.dataset.page));
$$('[data-goto]').forEach((button) => button.onclick = () => goTo(button.dataset.goto));
$('#refresh-button').onclick = async () => { await refreshAll(); toast('最新の口座情報に更新しました'); };
$('#refresh-db').onclick = loadDatabase;
$('#copy-account').onclick = () => { navigator.clipboard.writeText(String(state.user.id)); toast('口座IDをコピーしました'); };
$('#logout-button').onclick = async () => {
  await api('/api/auth/logout', { method: 'POST' });
  localStorage.removeItem('vulnbank_session');
  location.reload();
};

$('#transfer-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  try {
    const result = await api('/api/transfers', { method: 'POST', body: JSON.stringify(formJson(event.currentTarget)) });
    $('#transfer-result').className = 'form-message success';
    $('#transfer-result').innerHTML = result.message;
    await refreshAll();
  } catch (error) { $('#transfer-result').innerHTML = error.message; }
});

$('#coupon-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const result = await api('/api/coupons/redeem', { method: 'POST', body: JSON.stringify(formJson(event.currentTarget)) });
  toast(result.message);
  await refreshAll();
});

$('#beneficiary-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  await api('/api/beneficiaries', { method: 'POST', body: JSON.stringify(formJson(event.currentTarget)) });
  toast('振込先を追加しました');
  await loadBeneficiaries();
});

$('#support-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  await api('/api/support/tickets', { method: 'POST', body: JSON.stringify(formJson(event.currentTarget)) });
  toast('お問い合わせを送信しました');
  await loadTickets();
});

const startupNotice = new URLSearchParams(location.search).get('notice');
if (startupNotice) $('#notice').innerHTML = `<div class="toast">${startupNotice}</div>`;

(async () => {
  if (!state.session) return;
  try {
    state.user = await api(`/api/auth/me?session=${encodeURIComponent(state.session)}`);
    showApp();
    await refreshAll();
  } catch (_) { localStorage.removeItem('vulnbank_session'); }
})();
