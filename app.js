/* VESTIGIUM — site do jogador (common.js deve ser carregado antes) */
'use strict';

const app = document.getElementById('app');
let homeFilter = { q: '', status: 'all' };
let currentUser = null;

/* ============ Auth (login / registro / Google) ============ */
function updateUserChip() {
  const box = document.getElementById('userBox');
  if (!box) return;
  if (currentUser) {
    box.innerHTML = `<span class="user-chip" title="${esc(currentUser.email)}">◆ ${esc(currentUser.name)}</span>
      <button class="nav-link" id="logoutLink" style="background:none;border:none;cursor:pointer">Sair</button>`;
    document.getElementById('logoutLink').onclick = async () => {
      try { await fetch('/api/auth/logout', { method: 'POST', headers: authHeaders() }); } catch {}
      setSessionToken(null); currentUser = null;
      location.reload();
    };
  } else {
    box.innerHTML = '';
  }
}

function showAuthForm(mode) {
  const isLogin = mode === 'login';
  app.innerHTML = `
    <div class="form-card" style="max-width:440px">
      <h2>${isLogin ? 'Entrar no Vestigium' : 'Criar conta'}</h2>
      <p style="color:var(--text-muted);font-size:.9rem;margin-bottom:18px">
        ${isLogin ? 'Acesse com sua conta para investigar os casos.' : 'Crie sua conta gratuita para acessar os casos.'}
      </p>
      <form id="authForm">
        ${!isLogin ? `<div class="form-group"><label>Nome</label><input name="name" required placeholder="Seu nome"></div>` : ''}
        <div class="form-group"><label>Email</label><input name="email" type="email" required placeholder="voce@exemplo.com"></div>
        <div class="form-group"><label>Senha</label><input name="password" type="password" required minlength="6" placeholder="mínimo 6 caracteres"></div>
        <button type="submit" class="btn btn-primary btn-block">${isLogin ? 'Entrar' : 'Criar conta'}</button>
      </form>
      <div class="auth-divider"><span>ou</span></div>
      <div id="googleBtn" style="display:flex;justify-content:center;min-height:44px"></div>
      <p style="text-align:center;margin-top:16px;font-size:.9rem">
        <a href="#" id="switchMode" style="color:var(--accent-bright)">
          ${isLogin ? 'Não tem conta? Criar uma' : 'Já tem conta? Entrar'}
        </a>
      </p>
    </div>`;

  document.getElementById('switchMode').onclick = e => {
    e.preventDefault();
    showAuthForm(isLogin ? 'register' : 'login');
  };

  document.getElementById('authForm').onsubmit = async e => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const body = { email: fd.get('email'), password: fd.get('password') };
    if (!isLogin) body.name = fd.get('name');
    try {
      const r = await fetch(`/api/auth/${isLogin ? 'login' : 'register'}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });
      const data = await r.json();
      if (!r.ok) { toast(data.error || 'Erro de autenticação.'); return; }
      setSessionToken(data.token);
      currentUser = data.user;
      updateUserChip();
      toast(`Bem-vindo, ${data.user.name}!`);
      viewHome();
    } catch { toast('Servidor indisponível.'); }
  };

  // Botão "Entrar com Google"
  initGoogleButton();
}

async function initGoogleButton() {
  const el = document.getElementById('googleBtn');
  try {
    const cfg = await (await fetch('/api/config')).json();
    if (!cfg.googleClientId) {
      el.innerHTML = `<span style="color:var(--text-muted);font-size:.8rem">Login com Google indisponível (configure GOOGLE_CLIENT_ID)</span>`;
      return;
    }
    const tryInit = () => {
      if (!window.google?.accounts?.id) { setTimeout(tryInit, 300); return; }
      google.accounts.id.initialize({
        client_id: cfg.googleClientId,
        callback: async resp => {
          const r = await fetch('/api/auth/google', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ credential: resp.credential })
          });
          const data = await r.json();
          if (!r.ok) { toast(data.error || 'Falha no login Google.'); return; }
          setSessionToken(data.token);
          currentUser = data.user;
          updateUserChip();
          toast(`Bem-vindo, ${data.user.name}!`);
          viewHome();
        }
      });
      google.accounts.id.renderButton(el, { theme: 'filled_black', size: 'large', text: 'continue_with', locale: 'pt-BR', width: 320 });
    };
    tryInit();
  } catch {
    el.innerHTML = `<span style="color:var(--text-muted);font-size:.8rem">Servidor indisponível.</span>`;
  }
}

async function viewAuth() {
  showAuthForm('login');
}

/* ============ Home ============ */
async function viewHome() {
  let cases;
  try { cases = await apiGetCases(); }
  catch {
    app.innerHTML = `<div class="empty"><div class="big">◈</div><p>Servidor indisponível. Rode <code>node server.js</code> ou INICIAR-SITE.bat.</p></div>`;
    return;
  }
  cases.sort((a, b) => b.createdAt - a.createdAt);
  const numbers = caseNumbers(cases);

  app.innerHTML = `
    <section class="hero">
      <div class="panel-label">Central de Investigação</div>
      <h1>Fragmentos da verdade.</h1>
      <p>Acesse os arquivos, examine os vestígios e reconstrua aquilo que foi perdido.</p>
    </section>
    <div class="search-panel">
      <div class="panel-label"><span>Busca de Arquivos</span><span class="search-icon">⌕</span></div>
      <input class="search-input" id="searchInput" placeholder="Pesquisar casos, vestígios..." value="${esc(homeFilter.q)}">
      <div class="filter-chips">
        <button class="chip ${homeFilter.status === 'all' ? 'active' : ''}" data-s="all">Todos</button>
        <button class="chip ${homeFilter.status === 'unsolved' ? 'active' : ''}" data-s="unsolved">Não resolvidos</button>
        <button class="chip chip-solved ${homeFilter.status === 'solved' ? 'active' : ''}" data-s="solved">Resolvidos</button>
      </div>
    </div>
    <div id="caseGrid"></div>
  `;

  function render() {
    const q = homeFilter.q.toLowerCase();
    const list = cases.filter(c =>
      (homeFilter.status === 'all' || c.status === homeFilter.status || (homeFilter.status === 'unsolved' && !c.status)) &&
      (!q || (c.title + ' ' + c.description).toLowerCase().includes(q))
    );
    document.getElementById('caseGrid').innerHTML = list.length
      ? `<div class="case-grid">${list.map(c => caseCard(c, numbers[c.id])).join('')}</div>`
      : `<div class="empty"><div class="big">◈</div><p>Nenhum caso encontrado.</p></div>`;
  }

  document.getElementById('searchInput').oninput = e => { homeFilter.q = e.target.value; render(); };
  document.querySelectorAll('.chip').forEach(ch => ch.onclick = () => {
    homeFilter.status = ch.dataset.s;
    document.querySelectorAll('.chip').forEach(x => x.classList.toggle('active', x.dataset.s === homeFilter.status));
    render();
  });
  render();
}

function caseCard(c, num) {
  const price = c.free
    ? '<span class="badge badge-free">Grátis</span>'
    : `<span class="badge badge-paid">${fmtMoney(c.price)}</span>`;
  return `
    <a class="case-card" href="#/caso/${c.id}">
      <div class="case-number">${num}</div>
      <div class="case-title">${esc(c.title)}</div>
      <div class="case-excerpt">${esc((c.description || '').split('\n')[0])}</div>
      <div class="case-meta">
        ${statusBadge(c.status || 'unsolved')}
        ${price}
      </div>
    </a>`;
}

/* ============ Detalhe do caso ============ */
async function viewCase(id) {
  let cases, c;
  try {
    cases = await apiGetCases();
    c = await apiGetCase(id);
  } catch {
    app.innerHTML = `<div class="empty"><div class="big">◈</div><p>Servidor indisponível.</p></div>`;
    return;
  }
  if (!c) { app.innerHTML = `<div class="empty"><div class="big">◈</div><p>Caso não encontrado.</p><a class="btn btn-ghost" href="#/" style="margin-top:14px">Voltar</a></div>`; return; }

  const locked = !c.free && c.locked === true;
  const attachments = c.attachments || [];
  const images = attachments.filter(isImage);
  const docs = attachments.filter(a => !isImage(a));

  // Perguntas do enigma (novo formato) ou solução única (legado)
  const questions = (c.questions && c.questions.length)
    ? c.questions
    : (c.solution ? [{ question: 'Quem é o culpado?', answer: c.solution, note: c.solutionNote }] : []);

  const coverImg = images[0];
  const coverHtml = coverImg
    ? `<div class="case-detail-cover"><img src="${coverImg.data}" alt=""></div>`
    : `<div class="case-detail-cover placeholder"><span>✦</span></div>`;

  const num = caseNumbers(cases)[c.id];
  app.innerHTML = `
    <a class="back-link" href="#/">← Voltar aos casos</a>
    ${coverHtml}
    <div class="detail-header">
      <div class="case-number">${num} · ${esc(c.category || 'HOMICÍDIO')}</div>
      <h1>${esc(c.title)}</h1>
      <div class="detail-meta">
        ${statusBadge(c.status || 'unsolved')}
        ${c.free ? '<span class="badge badge-free">Grátis</span>' : `<span class="badge badge-paid">${fmtMoney(c.price)}</span>`}
        · ${fmtDate(c.createdAt)} · ${attachments.length} anexo(s)
      </div>
    </div>
    <div class="detail-text">${locked ? esc((c.description || '').slice(0, 300)) + '…' : esc(c.description)}</div>

    ${locked ? `
      <div class="paywall">
        <img class="paywall-sigil" src="assets/sigilo-4.jpg" alt="sigilo">
        <h3>Arquivo Restrito</h3>
        <p>Este é um caso pago. Desbloqueie para ver a descrição completa, todos os documentos, fotos e baixar o PDF.</p>
        <div class="price">${fmtMoney(c.price)}</div>
        <button class="btn btn-primary" id="buyBtn">Desbloquear caso</button>
        <p class="locked-note">Pagamento via Mercado Pago — Pix, cartão ou boleto</p>
      </div>` : `
      <div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:10px">
        <button class="btn btn-primary" id="zipBtn">✦ Baixar arquivos do caso (.zip)</button>
      </div>

      ${renderQuestions(questions)}

      ${images.length ? `<h3 class="section-title">◈ Fotos (${images.length})</h3><div class="attach-grid">
        ${images.map(a => `
          <div class="attach-item" data-att="${a.id}">
            <img src="${a.data}" alt="${esc(a.name)}">
            <div class="attach-info">
              <div class="attach-name">${esc(a.name)}</div>
              <div class="attach-size">${fmtSize(a.size || 0)}</div>
              <div class="attach-actions">
                <button class="btn btn-ghost btn-sm att-view" data-att="${a.id}">Visualizar</button>
                <a class="btn btn-ghost btn-sm" href="${a.data}" download="${esc(a.name)}">Baixar</a>
              </div>
            </div>
          </div>`).join('')}
      </div>` : ''}

      ${docs.length ? `<h3 class="section-title">◈ Documentos e anexos (${docs.length})</h3>
        <div class="file-list">
          ${docs.map(a => `
            <div class="file-tile">
              <span class="file-icon">${isPdf(a) ? '◆' : '◇'}</span>
              <div class="file-info">
                <div class="file-name">${esc(a.name)}</div>
                <div class="file-size">${fmtSize(a.size || 0)} · ${esc(a.type || 'arquivo')}</div>
              </div>
              <button class="btn btn-ghost btn-sm att-view" data-att="${a.id}">Abrir</button>
              <a class="btn btn-ghost btn-sm" href="${a.data}" download="${esc(a.name)}">Baixar</a>
            </div>`).join('')}
        </div>` : ''}
    `}
  `;

  // Preview de anexos
  document.querySelectorAll('.att-view').forEach(btn =>
    btn.onclick = () => {
      const a = attachments.find(x => x.id === btn.dataset.att);
      if (a) previewAttachment(a);
    });
  document.querySelectorAll('.attach-item img').forEach(img =>
    img.onclick = () => {
      const a = attachments.find(x => x.id === img.parentElement.dataset.att);
      if (a) previewAttachment(a);
    });

  // Verificação das perguntas do enigma
  document.querySelectorAll('.guess-check').forEach(btn =>
    btn.onclick = () => {
      const i = +btn.dataset.q;
      const q = questions[i];
      const input = document.getElementById(`guessInput-${i}`);
      const res = document.getElementById(`guessResult-${i}`);
      if (!input.value.trim()) return;
      const ok = normalize(input.value) === normalize(q.answer);
      res.innerHTML = ok
        ? `<div class="guess-ok">✓ Correto! <strong>${esc(q.answer)}</strong><br><span style="font-size:.85rem">${esc(q.note || 'Resposta certa. Excelente investigação.')}</span></div>`
        : `<div class="guess-fail">✕ Incorreto. Analise os vestígios novamente.</div>`;
    });

  // Compra via Mercado Pago
  const buyBtn = document.getElementById('buyBtn');
  if (buyBtn) buyBtn.onclick = async () => {
    buyBtn.disabled = true;
    buyBtn.textContent = 'Redirecionando ao pagamento…';
    try {
      const r = await fetch('/api/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ caseId: c.id, title: c.title, price: c.price })
      });
      const data = await r.json();
      if (data.init_point) {
        location.href = data.init_point;
      } else {
        toast(data.error || 'Erro ao iniciar pagamento.');
        buyBtn.disabled = false;
        buyBtn.textContent = `Desbloquear por ${fmtMoney(c.price)}`;
      }
    } catch (e) {
      toast('Falha de conexão com o servidor.');
      buyBtn.disabled = false;
      buyBtn.textContent = `Desbloquear por ${fmtMoney(c.price)}`;
    }
  };

  // Retorno do Mercado Pago
  if (pendingPayment && pendingPayment.payment_id) {
    const { payment_id, status } = pendingPayment;
    pendingPayment = null;
    if (status === 'success' || status === 'pending') {
      try {
        const r = await fetch(`/api/verify?payment_id=${encodeURIComponent(payment_id)}`);
        const v = await r.json();
        if (v.approved && v.caseId === c.id && v.token) {
          setUnlockToken(c.id, v.token);
          // Vincula a compra à conta (desbloqueio em qualquer dispositivo)
          if (currentUser) {
            try {
              await fetch('/api/me/unlock', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', ...authHeaders() },
                body: JSON.stringify({ caseId: c.id, token: v.token })
              });
            } catch {}
          }
          toast('Pagamento aprovado! Caso desbloqueado.');
        } else {
          toast('Pagamento não aprovado (' + (v.status || 'pendente') + ').');
        }
      } catch { toast('Não foi possível confirmar o pagamento.'); }
      viewCase(id);
      return;
    } else if (status === 'failure') {
      toast('Pagamento cancelado ou recusado.');
    }
  }

  const zipBtn = document.getElementById('zipBtn');
  if (zipBtn) zipBtn.onclick = () => exportZip(c);
}

/* Renderiza os painéis de perguntas do enigma */
function renderQuestions(questions) {
  if (!questions.length) return '';
  return `
    <h3 class="section-title">◈ Suas conclusões</h3>
    ${questions.map((q, i) => `
      <div class="guess-panel">
        <p><strong>Pergunta ${i + 1}:</strong> ${esc(q.question)}</p>
        <div class="guess-row">
          <input class="search-input" id="guessInput-${i}" placeholder="Sua resposta...">
          <button class="btn btn-primary guess-check" data-q="${i}">Verificar</button>
        </div>
        <div id="guessResult-${i}"></div>
      </div>`).join('')}`;
}

/* ============ Exportar ZIP com os anexos do caso ============ */
const MIME_EXT = {
  'image/jpeg': 'jpg', 'image/png': 'png', 'image/gif': 'gif', 'image/webp': 'webp', 'image/svg+xml': 'svg',
  'audio/mpeg': 'mp3', 'audio/mp3': 'mp3', 'audio/wav': 'wav', 'audio/ogg': 'ogg', 'audio/mp4': 'm4a',
  'video/mp4': 'mp4', 'video/webm': 'webm', 'video/quicktime': 'mov',
  'application/pdf': 'pdf',
  'text/plain': 'txt', 'text/markdown': 'md', 'text/csv': 'csv', 'application/json': 'json',
  'application/msword': 'doc',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
  'application/vnd.ms-excel': 'xls',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xlsx'
};

function attachmentFilename(a, index) {
  let name = a.name || `arquivo-${index + 1}`;
  // Se o arquivo não tem extensão, deduz pelo tipo MIME
  if (!/\.[a-z0-9]{2,5}$/i.test(name)) {
    const ext = MIME_EXT[a.type] || 'bin';
    name += '.' + ext;
  }
  return name;
}

async function exportZip(c) {
  if (typeof JSZip === 'undefined') { toast('Biblioteca ZIP não carregada. Verifique sua conexão.'); return; }
  const zip = new JSZip();

  // Ficha do caso como .txt
  const info = [
    'VESTIGIUM — DOSSIÊ DO CASO',
    '='.repeat(40),
    `Título:    ${c.title}`,
    `Categoria: ${c.category || '—'}`,
    `Status:    ${(STATUS[c.status] || {}).label || c.status || '—'}`,
    `Data:      ${fmtDate(c.createdAt)}`,
    `Acesso:    ${c.free ? 'Grátis' : 'Pago — ' + fmtMoney(c.price)}`,
    '',
    'DESCRIÇÃO DO CASO',
    '-'.repeat(40),
    c.description || '',
    '',
    'ANEXOS INCLUSOS NESTE ARQUIVO',
    '-'.repeat(40),
    ...(c.attachments || []).map((a, i) => `${i + 1}. ${attachmentFilename(a, i)} (${fmtSize(a.size || 0)})`)
  ].join('\n');
  zip.file('FICHA_DO_CASO.txt', info);

  // Anexos em seus formatos originais
  const seen = {};
  (c.attachments || []).forEach((a, i) => {
    let name = attachmentFilename(a, i);
    if (seen[name]) {
      const dot = name.lastIndexOf('.');
      name = dot > 0 ? `${name.slice(0, dot)}-${i + 1}${name.slice(dot)}` : `${name}-${i + 1}`;
    }
    seen[name] = true;
    zip.file(name, dataURLToBlob(a.data));
  });

  const blob = await zip.generateAsync({ type: 'blob' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `vestigium-${(c.title || 'caso').toLowerCase().replace(/[^a-z0-9]+/gi, '-')}.zip`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  toast('ZIP gerado! Verifique seus downloads.');
}


/* ============ Router ============ */
let pendingPayment = null;

function router() {
  let hash = location.hash || '#/';
  const qi = hash.indexOf('?');
  if (qi !== -1) {
    const params = new URLSearchParams(hash.slice(qi + 1));
    pendingPayment = { status: params.get('payment'), payment_id: params.get('payment_id') };
    hash = hash.slice(0, qi);
  }
  const mCase = hash.match(/^#\/caso\/(.+)$/);
  if (mCase) viewCase(mCase[1]);
  else viewHome();
}

window.addEventListener('hashchange', router);

(async () => {
  // Retorno do Mercado Pago: /?c=<caseId>&payment=<status>&payment_id=<id>
  const qs = new URLSearchParams(location.search);
  if (qs.get('c')) {
    pendingPayment = {
      status: qs.get('payment') || qs.get('status') || qs.get('collection_status'),
      payment_id: qs.get('payment_id') || qs.get('collection_id')
    };
    history.replaceState(null, '', location.pathname + '#/caso/' + qs.get('c'));
  }
  // Login obrigatório para acessar o site
  if (getSessionToken()) {
    currentUser = await apiGetMe();
    if (!currentUser) setSessionToken(null); // sessão expirada
  }
  updateUserChip();
  if (!currentUser) viewAuth();
  else router();
})();
