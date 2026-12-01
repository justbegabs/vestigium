/* VESTIGIUM — servidor estático + API de casos + Mercado Pago (zero dependências) */
'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = process.env.PORT || 8000;
const PUBLIC_URL = process.env.PUBLIC_URL || `http://localhost:${PORT}`;
const DATA_DIR = path.join(__dirname, 'data');
const CASES_FILE = path.join(DATA_DIR, 'cases.json');
const UNLOCK_FILE = path.join(DATA_DIR, 'unlocked.json');
const USERS_FILE = path.join(DATA_DIR, 'users.json');
const SESSIONS_FILE = path.join(DATA_DIR, 'sessions.json');

// Carrega .env manualmente (sem dependências)
try {
  const envFile = fs.readFileSync(path.join(__dirname, '.env'), 'utf8');
  for (const line of envFile.split('\n')) {
    const m = line.match(/^\s*([A-Z_]+)\s*=\s*(.+?)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
} catch {}

const MP_ACCESS_TOKEN = process.env.MP_ACCESS_TOKEN || '';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'vestigium';
const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID || '';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.pdf': 'application/pdf'
};

/* ============ Persistência ============ */
function loadJSON(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return fallback; }
}
function saveJSON(file, data) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(file, JSON.stringify(data, null, 2));
}

// Seeds iniciais (escritos apenas na primeira execução)
const SEEDS = require('./seed-data.js');
if (!fs.existsSync(CASES_FILE)) saveJSON(CASES_FILE, SEEDS);
if (!fs.existsSync(UNLOCK_FILE)) saveJSON(UNLOCK_FILE, {});
if (!fs.existsSync(USERS_FILE)) saveJSON(USERS_FILE, []);
if (!fs.existsSync(SESSIONS_FILE)) saveJSON(SESSIONS_FILE, {});

// Tokens de sessão do admin (em memória; expira ao reiniciar o servidor)
const adminTokens = new Set();

/* ============ Auth de usuários ============ */
const hashPassword = (pw, salt) =>
  crypto.scryptSync(String(pw), salt, 32).toString('hex');

function createSession(userId) {
  const token = crypto.randomUUID();
  const sessions = loadJSON(SESSIONS_FILE, {});
  sessions[token] = { userId, created: Date.now() };
  saveJSON(SESSIONS_FILE, sessions);
  return token;
}

function sessionUser(req) {
  const auth = req.headers['authorization'] || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : null;
  if (!token) return null;
  const s = loadJSON(SESSIONS_FILE, {})[token];
  if (!s) return null;
  return loadJSON(USERS_FILE, []).find(u => u.id === s.userId) || null;
}

const publicUser = u => ({ id: u.id, name: u.name, email: u.email, unlocked: u.unlocked || [] });

/* ============ Helpers HTTP ============ */
function sendJSON(res, status, obj) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(obj));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', c => { data += c; if (data.length > 50e6) req.destroy(); });
    req.on('end', () => { try { resolve(JSON.parse(data || '{}')); } catch { resolve({}); } });
    req.on('error', reject);
  });
}

const requireAdmin = req => adminTokens.has(req.headers['x-admin-token']);

// Remove conteúdo restrito de casos pagos
function publicCase(c) {
  if (c.free) return c;
  return { ...c, attachments: [], description: (c.description || '').slice(0, 300), locked: true };
}

const isValidUnlockToken = (caseId, token) =>
  !!token && loadJSON(UNLOCK_FILE, {})[caseId] === token;

/* ============ Servidor ============ */
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const pathname = decodeURIComponent(url.pathname);

  /* ---------- API: Config pública ---------- */
  if (pathname === '/api/config' && req.method === 'GET') {
    return sendJSON(res, 200, { googleClientId: GOOGLE_CLIENT_ID || null });
  }

  /* ---------- API: Auth ---------- */

  // Registro com email + senha
  if (pathname === '/api/auth/register' && req.method === 'POST') {
    const { name, email, password } = await readBody(req);
    if (!name || !email || !password || password.length < 6) {
      return sendJSON(res, 400, { error: 'Preencha nome, email e senha (mín. 6 caracteres).' });
    }
    const users = loadJSON(USERS_FILE, []);
    const mail = String(email).toLowerCase().trim();
    if (users.find(u => u.email === mail)) {
      return sendJSON(res, 400, { error: 'Este email já possui uma conta.' });
    }
    const salt = crypto.randomBytes(16).toString('hex');
    const user = {
      id: crypto.randomUUID(),
      name: String(name).trim().slice(0, 80),
      email: mail,
      passHash: hashPassword(password, salt),
      salt,
      provider: 'password',
      unlocked: [],
      createdAt: Date.now()
    };
    users.push(user); saveJSON(USERS_FILE, users);
    return sendJSON(res, 200, { token: createSession(user.id), user: publicUser(user) });
  }

  // Login com email + senha
  if (pathname === '/api/auth/login' && req.method === 'POST') {
    const { email, password } = await readBody(req);
    const user = loadJSON(USERS_FILE, []).find(u => u.email === String(email).toLowerCase().trim());
    if (!user || user.provider !== 'password' || hashPassword(password || '', user.salt) !== user.passHash) {
      return sendJSON(res, 401, { error: 'Email ou senha incorretos.' });
    }
    return sendJSON(res, 200, { token: createSession(user.id), user: publicUser(user) });
  }

  // Login com Google (ID token do Google Identity Services)
  if (pathname === '/api/auth/google' && req.method === 'POST') {
    if (!GOOGLE_CLIENT_ID) return sendJSON(res, 500, { error: 'GOOGLE_CLIENT_ID não configurado.' });
    const { credential } = await readBody(req);
    if (!credential) return sendJSON(res, 400, { error: 'Token ausente.' });
    try {
      const r = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(credential)}`);
      const info = await r.json();
      if (!r.ok || info.aud !== GOOGLE_CLIENT_ID || info.email_verified !== 'true') {
        return sendJSON(res, 401, { error: 'Token do Google inválido.' });
      }
      const users = loadJSON(USERS_FILE, []);
      const mail = info.email.toLowerCase();
      let user = users.find(u => u.email === mail);
      if (!user) {
        user = {
          id: crypto.randomUUID(), name: info.name || mail.split('@')[0],
          email: mail, provider: 'google', googleSub: info.sub,
          unlocked: [], createdAt: Date.now()
        };
        users.push(user); saveJSON(USERS_FILE, users);
      }
      return sendJSON(res, 200, { token: createSession(user.id), user: publicUser(user) });
    } catch (e) {
      return sendJSON(res, 500, { error: 'Falha ao validar com o Google.', detail: e.message });
    }
  }

  // Dados do usuário logado
  if (pathname === '/api/me' && req.method === 'GET') {
    const user = sessionUser(req);
    if (!user) return sendJSON(res, 401, { error: 'unauthorized' });
    return sendJSON(res, 200, { user: publicUser(user) });
  }

  // Logout
  if (pathname === '/api/auth/logout' && req.method === 'POST') {
    const auth = req.headers['authorization'] || '';
    const token = auth.startsWith('Bearer ') ? auth.slice(7) : null;
    if (token) {
      const sessions = loadJSON(SESSIONS_FILE, {});
      delete sessions[token];
      saveJSON(SESSIONS_FILE, sessions);
    }
    return sendJSON(res, 200, { ok: true });
  }

  // Vincula desbloqueio de compra à conta do usuário
  if (pathname === '/api/me/unlock' && req.method === 'POST') {
    const user = sessionUser(req);
    if (!user) return sendJSON(res, 401, { error: 'Faça login para registrar a compra.' });
    const { caseId, token } = await readBody(req);
    if (!isValidUnlockToken(caseId, token)) {
      return sendJSON(res, 400, { error: 'Token de desbloqueio inválido.' });
    }
    const users = loadJSON(USERS_FILE, []);
    const u = users.find(x => x.id === user.id);
    if (!u.unlocked.includes(caseId)) { u.unlocked.push(caseId); saveJSON(USERS_FILE, u); }
    return sendJSON(res, 200, { ok: true });
  }

  /* ---------- API: Casos (público) ---------- */

  // Lista pública — casos pagos sem anexos e descrição truncada
  if (pathname === '/api/cases' && req.method === 'GET') {
    return sendJSON(res, 200, loadJSON(CASES_FILE, []).map(publicCase));
  }

  // Detalhe de caso — pago exige token de desbloqueio
  const mCaseGet = pathname.match(/^\/api\/cases\/([^/]+)$/);
  if (mCaseGet && req.method === 'GET') {
    const c = loadJSON(CASES_FILE, []).find(x => x.id === mCaseGet[1]);
    if (!c) return sendJSON(res, 404, { error: 'not found' });
    const token = url.searchParams.get('token');
    const user = sessionUser(req);
    const accountUnlocked = user && (user.unlocked || []).includes(c.id);
    if (!c.free && !accountUnlocked && !isValidUnlockToken(c.id, token)) {
      return sendJSON(res, 200, publicCase(c));
    }
    return sendJSON(res, 200, c);
  }

  /* ---------- API: Casos (admin) ---------- */

  if (pathname === '/api/admin-check' && req.method === 'POST') {
    const { password } = await readBody(req);
    if (password !== ADMIN_PASSWORD) return sendJSON(res, 200, { ok: false });
    const token = crypto.randomUUID();
    adminTokens.add(token);
    return sendJSON(res, 200, { ok: true, token });
  }

  if (pathname.startsWith('/api/admin/cases')) {
    if (!requireAdmin(req)) return sendJSON(res, 401, { error: 'unauthorized' });
    const mId = pathname.match(/^\/api\/admin\/cases\/([^/]+)$/);
    const cases = loadJSON(CASES_FILE, []);

    if (pathname === '/api/admin/cases' && req.method === 'GET') {
      return sendJSON(res, 200, cases);
    }
    if (pathname === '/api/admin/cases' && req.method === 'POST') {
      const c = await readBody(req);
      if (!c.title || !c.description) return sendJSON(res, 400, { error: 'dados inválidos' });
      const item = {
        id: c.id || crypto.randomBytes(6).toString('hex'),
        title: String(c.title), category: String(c.category || ''),
        price: c.free ? 0 : Number(c.price) || 0,
        free: !!c.free, status: c.status || 'unsolved',
        questions: Array.isArray(c.questions) ? c.questions : [],
        solution: String(c.solution || ''), solutionNote: String(c.solutionNote || ''),
        description: String(c.description),
        createdAt: c.createdAt || Date.now(),
        attachments: Array.isArray(c.attachments) ? c.attachments : []
      };
      cases.push(item); saveJSON(CASES_FILE, cases);
      return sendJSON(res, 200, item);
    }
    if (mId && req.method === 'PUT') {
      const idx = cases.findIndex(x => x.id === mId[1]);
      if (idx === -1) return sendJSON(res, 404, { error: 'not found' });
      const c = await readBody(req);
      cases[idx] = { ...cases[idx], ...c, id: mId[1] };
      saveJSON(CASES_FILE, cases);
      return sendJSON(res, 200, cases[idx]);
    }
    if (mId && req.method === 'DELETE') {
      const idx = cases.findIndex(x => x.id === mId[1]);
      if (idx === -1) return sendJSON(res, 404, { error: 'not found' });
      cases.splice(idx, 1); saveJSON(CASES_FILE, cases);
      return sendJSON(res, 200, { ok: true });
    }
  }

  /* ---------- API: Mercado Pago ---------- */

  if (pathname === '/api/checkout' && req.method === 'POST') {
    if (!MP_ACCESS_TOKEN) {
      return sendJSON(res, 500, { error: 'MP_ACCESS_TOKEN não configurado. Crie um arquivo .env com sua credencial.' });
    }
    const { caseId, title, price } = await readBody(req);
    if (!caseId || !title || !(price > 0)) {
      return sendJSON(res, 400, { error: 'Dados inválidos' });
    }
    try {
      const mpRes = await fetch('https://api.mercadopago.com/checkout/preferences', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${MP_ACCESS_TOKEN}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          items: [{
            title: `Caso VESTIGIUM: ${title}`,
            quantity: 1,
            unit_price: Number(price),
            currency_id: 'BRL'
          }],
          external_reference: caseId,
          back_urls: {
            success: `${PUBLIC_URL}/?c=${encodeURIComponent(caseId)}&payment=success`,
            failure: `${PUBLIC_URL}/?c=${encodeURIComponent(caseId)}&payment=failure`,
            pending: `${PUBLIC_URL}/?c=${encodeURIComponent(caseId)}&payment=pending`
          },
          // auto_return exige back_urls públicas HTTPS — desativado em localhost
          ...(PUBLIC_URL.startsWith('https://') ? { auto_return: 'approved' } : {}),
          ...(PUBLIC_URL.startsWith('https://') ? { notification_url: `${PUBLIC_URL}/api/webhook` } : {})
        })
      });
      const pref = await mpRes.json();
      if (!mpRes.ok) return sendJSON(res, 502, { error: 'Erro Mercado Pago', detail: pref });
      return sendJSON(res, 200, { init_point: pref.init_point });
    } catch (e) {
      return sendJSON(res, 500, { error: 'Falha ao criar pagamento', detail: e.message });
    }
  }

  // Webhook do Mercado Pago
  if (pathname === '/api/webhook' && req.method === 'POST') {
    const body = await readBody(req);
    console.log('[webhook]', JSON.stringify(body));
    return sendJSON(res, 200, { ok: true });
  }

  // Confirma pagamento e emite token de desbloqueio
  if (pathname === '/api/verify' && req.method === 'GET') {
    const paymentId = url.searchParams.get('payment_id');
    if (!paymentId || !MP_ACCESS_TOKEN) {
      return sendJSON(res, 400, { approved: false });
    }
    try {
      const mpRes = await fetch(`https://api.mercadopago.com/v1/payments/${paymentId}`, {
        headers: { 'Authorization': `Bearer ${MP_ACCESS_TOKEN}` }
      });
      const payment = await mpRes.json();
      const approved = payment.status === 'approved';
      let token = null;
      if (approved && payment.external_reference) {
        const unlocked = loadJSON(UNLOCK_FILE, {});
        token = crypto.randomUUID();
        unlocked[payment.external_reference] = token;
        saveJSON(UNLOCK_FILE, unlocked);
      }
      return sendJSON(res, 200, {
        approved,
        status: payment.status,
        caseId: payment.external_reference,
        token
      });
    } catch (e) {
      return sendJSON(res, 500, { approved: false, error: e.message });
    }
  }

  /* ---------- Arquivos estáticos ---------- */
  let filePath = pathname === '/' ? '/index.html' : pathname;
  filePath = path.normalize(path.join(__dirname, filePath));
  if (!filePath.startsWith(__dirname)) {
    res.writeHead(403); return res.end('Forbidden');
  }
  fs.readFile(filePath, (err, data) => {
    if (err) { res.writeHead(404); return res.end('Not found'); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(filePath).toLowerCase()] || 'application/octet-stream' });
    res.end(data);
  });
});

server.listen(PORT, () => {
  console.log(`VESTIGIUM rodando em ${PUBLIC_URL}`);
  console.log(`  Site público:  ${PUBLIC_URL}/`);
  console.log(`  Administração: ${PUBLIC_URL}/admin.html`);
  if (!MP_ACCESS_TOKEN) {
    console.log('⚠  MP_ACCESS_TOKEN não configurado — pagamentos ficarão indisponíveis.');
    console.log('   Crie um arquivo .env com: MP_ACCESS_TOKEN=APP_USR-...');
  }
});
