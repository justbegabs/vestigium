/* ENIGMAS — servidor estático + integração Mercado Pago (zero dependências) */
'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = process.env.PORT || 8000;
const PUBLIC_URL = process.env.PUBLIC_URL || `http://localhost:${PORT}`;

// Carrega .env manualmente (sem dependências)
try {
  const envFile = fs.readFileSync(path.join(__dirname, '.env'), 'utf8');
  for (const line of envFile.split('\n')) {
    const m = line.match(/^\s*([A-Z_]+)\s*=\s*(.+?)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
} catch {}

const MP_ACCESS_TOKEN = process.env.MP_ACCESS_TOKEN || '';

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

function sendJSON(res, status, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', c => { data += c; if (data.length > 1e6) req.destroy(); });
    req.on('end', () => { try { resolve(JSON.parse(data || '{}')); } catch { resolve({}); } });
    req.on('error', reject);
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const pathname = decodeURIComponent(url.pathname);

  // ---------- API ----------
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
            title: `Caso ENIGMAS: ${title}`,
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

  // Webhook do Mercado Pago (notificação de pagamento)
  if (pathname === '/api/webhook' && req.method === 'POST') {
    // O MP envia { type: 'payment', data: { id } } — apenas logamos;
    // a confirmação real acontece via /api/verify no retorno do comprador.
    const body = await readBody(req);
    console.log('[webhook]', JSON.stringify(body));
    return sendJSON(res, 200, { ok: true });
  }

  // Verificação de senha do admin (define ADMIN_PASSWORD no .env)
  if (pathname === '/api/admin-check' && req.method === 'POST') {
    const { password } = await readBody(req);
    const expected = process.env.ADMIN_PASSWORD || 'vestigium';
    return sendJSON(res, 200, { ok: password === expected });
  }

  // Confirma status do pagamento após retorno do checkout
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
      return sendJSON(res, 200, {
        approved: payment.status === 'approved',
        status: payment.status,
        caseId: payment.external_reference
      });
    } catch (e) {
      return sendJSON(res, 500, { approved: false, error: e.message });
    }
  }

  // ---------- Arquivos estáticos ----------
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
  console.log(`ENIGMAS rodando em ${PUBLIC_URL}`);
  if (!MP_ACCESS_TOKEN) {
    console.log('⚠  MP_ACCESS_TOKEN não configurado — pagamentos ficarão indisponíveis.');
    console.log('   Crie um arquivo .env com: MP_ACCESS_TOKEN=APP_USR-...');
  }
});
