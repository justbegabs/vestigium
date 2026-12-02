/* VESTIGIUM — site do jogador (common.js deve ser carregado antes) */
'use strict';

const app = document.getElementById('app');
let homeFilter = { q: '', status: 'all' };
let currentUser = null;

/* ============ Auth (login / registro / Google) ============ */
function updateUserChip() {
  const box = document.getElementById('userBox');
  const access = document.getElementById('accessName');
  if (access) access.textContent = currentUser ? currentUser.name.toUpperCase().replace(/\s+/g, '_') : 'INVESTIGADOR';
  if (box) box.innerHTML = '';

  const perfil = document.getElementById('perfilNav');
  if (perfil && currentUser) {
    perfil.onclick = () => {
      const modal = document.createElement('div');
      modal.className = 'modal-backdrop';
      modal.innerHTML = `
        <div class="modal" style="max-width:380px">
          <div class="modal-head"><span class="modal-title">Perfil</span><button class="modal-close">✕</button></div>
          <div class="modal-body" style="text-align:center">
            <div style="font-size:2.4rem;color:var(--accent-deep)">◉</div>
            <div style="font-weight:700;color:#fff;font-size:1.1rem;margin:10px 0 4px">${esc(currentUser.name)}</div>
            <div style="color:var(--text-muted);font-size:.85rem;margin-bottom:6px">${esc(currentUser.email)}</div>
            <div style="color:var(--text-muted);font-size:.8rem;margin-bottom:18px">Casos desbloqueados: ${(currentUser.unlocked || []).length}</div>
            <button class="btn btn-danger btn-block" id="logoutBtnModal">Sair da conta</button>
          </div>
        </div>`;
      document.body.appendChild(modal);
      const close = () => modal.remove();
      modal.querySelector('.modal-close').onclick = close;
      modal.onclick = e => { if (e.target === modal) close(); };
      modal.querySelector('#logoutBtnModal').onclick = async () => {
        try { await fetch('/api/auth/logout', { method: 'POST', headers: authHeaders() }); } catch {}
        setSessionToken(null); currentUser = null;
        location.reload();
      };
    };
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

/* ============ Home (dashboard) ============ */
async function viewHome() {
  let cases;
  try { cases = await apiGetCases(); }
  catch {
    app.innerHTML = `<div class="empty"><div class="big">◈</div><p>Servidor indisponível. Rode <code>node server.js</code> ou INICIAR-SITE.bat.</p></div>`;
    return;
  }
  cases.sort((a, b) => b.createdAt - a.createdAt);
  const numbers = caseNumbers(cases);

  const total = cases.length;
  const solved = cases.filter(c => c.status === 'solved').length;
  const progress = cases.filter(c => c.status === 'progress').length;
  const unsolved = total - solved - progress;
  const featured = cases.slice(0, 3);
  const dossier = cases[0];

  // Evidências recentes = anexos mais recentes (por data do caso)
  const recentEvidence = cases
    .flatMap(c => (c.attachments || []).map(a => ({ ...a, caseTitle: c.title, date: c.createdAt })))
    .slice(0, 4);

  const featCard = (c, num) => {
    const img = (c.attachments || []).find(isImage);
    return `
    <a class="feat-card" href="#/caso/${c.id}">
      <div class="feat-head">
        <span class="feat-num">CASO ${num.replace('CASE ', '#')}</span>
        ${statusBadge(c.status || 'unsolved')}
      </div>
      <div class="f-title">${esc(c.title)}</div>
      <div class="f-sub">${esc((c.description || '').split('\n')[0].slice(0, 60))}…</div>
      <div class="feat-cover">${img ? `<img src="${img.data}" alt="">` : `<span class="glyph">✦</span>`}</div>
      <div class="feat-link">VER DETALHES →</div>
    </a>`;
  };

  const connNodes = `
    <div class="conn-node" style="left:12%;top:15%">▤</div>
    <div class="conn-node" style="right:14%;top:10%">◉</div>
    <div class="conn-node" style="left:8%;bottom:15%">▣</div>
    <div class="conn-node" style="right:10%;bottom:20%">▣</div>
    <div class="conn-node" style="left:38%;top:5%">▤</div>
    <div class="conn-node" style="right:35%;bottom:8%">◉</div>
    <div class="conn-node center" style="left:calc(50% - 28px);top:calc(50% - 28px)">◈</div>`;

  const dImg = dossier && (dossier.attachments || []).find(isImage);

  app.innerHTML = `
    <div class="hero-banner" id="top">
      <div class="hb-label">BEM-VINDO AO</div>
      <h1>VESTIGIUM</h1>
      <div class="hb-tag">Análise. Conecte. Resolva.</div>
    </div>

    <div class="search-row">
      <input class="search-input" id="searchInput" placeholder="Pesquisar casos, nomes, locais, evidências..." value="${esc(homeFilter.q)}">
      <select class="search-select" id="statusFilter">
        <option value="all" ${homeFilter.status === 'all' ? 'selected' : ''}>Todos</option>
        <option value="unsolved" ${homeFilter.status === 'unsolved' ? 'selected' : ''}>Não resolvidos</option>
        <option value="solved" ${homeFilter.status === 'solved' ? 'selected' : ''}>Resolvidos</option>
      </select>
    </div>

    <div class="stats-row">
      <div class="stat-card st-cases"><div class="stat-label"><span class="st-ico">▣</span> Casos Totais</div><div class="stat-value">${total}</div></div>
      <div class="stat-card st-solved"><div class="stat-label"><span class="st-ico">✓</span> Resolvidos</div><div class="stat-value">${solved}</div></div>
      <div class="stat-card st-progress"><div class="stat-label"><span class="st-ico">◔</span> Em Andamento</div><div class="stat-value">${progress}</div></div>
      <div class="stat-card st-archived"><div class="stat-label"><span class="st-ico">▥</span> Não Resolvidos</div><div class="stat-value">${unsolved}</div></div>
    </div>

    ${featured.length ? `
    <div class="section-head" id="destSec"><span class="sh-title">Destaques</span><a href="#casosSec" onclick="document.getElementById('casosSec').scrollIntoView({behavior:'smooth'});return false">VER TODOS →</a></div>
    <div class="feat-grid">${featured.map(c => featCard(c, numbers[c.id])).join('')}</div>` : ''}

    ${dossier ? `
    <div class="bottom-grid">
      <div class="panel">
        <div class="panel-head"><span><span class="ph-ico">▤</span> Dossiê do Caso</span><span>CASO ${numbers[dossier.id].replace('CASE ', '#')}</span></div>
        <div class="dossier-title">${esc(dossier.title)}</div>
        <div class="dossier-date">${fmtDate(dossier.createdAt)}</div>
        <div class="dossier-body">
          <div class="dossier-photo">${dImg ? `<img src="${dImg.data}" alt="">` : `<span class="glyph">✦</span>`}</div>
          <div class="dossier-stats">
            <div class="ds-row"><span>Status</span><span>${statusBadge(dossier.status || 'unsolved')}</span></div>
            <div class="ds-row"><span>Categoria</span><span>${esc(dossier.category || '—')}</span></div>
            <div class="ds-row"><span>Perguntas</span><span>${(dossier.questions || []).length || (dossier.solution ? 1 : 0)}</span></div>
            <div class="ds-row"><span>Evidências</span><span>${(dossier.attachments || []).length}</span></div>
          </div>
        </div>
        <div class="dossier-desc">${esc((dossier.description || '').split('\n').filter(Boolean).slice(1, 3).join(' ') || (dossier.description || '').slice(0, 200))}</div>
        <a class="btn btn-primary btn-block" href="#/caso/${dossier.id}">ACESSAR O CASO →</a>
      </div>
      <div>
        <div class="panel" id="conexSec">
          <div class="panel-head"><span><span class="ph-ico">✦</span> Quadro de Conexões</span></div>
          <div class="conn-canvas">${connNodes}</div>
          <div class="conn-legend"><span class="lg-p">Pessoas</span><span class="lg-l">Locais</span><span class="lg-e">Evidências</span><span class="lg-v">Eventos</span></div>
        </div>
        <div class="panel evidence-list" id="evidSec">
          <div class="panel-head"><span><span class="ph-ico">▣</span> Evidências Recentes</span><a href="#casosSec" style="color:var(--text-muted);font-size:.68rem;text-decoration:none">VER TODAS →</a></div>
          ${recentEvidence.length ? recentEvidence.map(a => `
            <div class="ev-item">
              <div class="ev-thumb">${isImage(a) ? `<img src="${a.data}" alt="">` : isPdf(a) ? '◆' : '◇'}</div>
              <div>
                <div class="ev-name">${esc(a.name)}</div>
                <div class="ev-meta">Arquivo · ${esc(a.caseTitle)}</div>
              </div>
              <span class="ev-date">${fmtDate(a.date)}</span>
            </div>`).join('')
          : '<div class="ev-item"><span class="ev-meta">Nenhuma evidência registrada.</span></div>'}
        </div>
      </div>
    </div>` : ''}

    <div class="section-head" id="casosSec"><span class="sh-title">Casos</span></div>
    <div id="caseGrid"></div>
  `;

  function render() {
    const q = homeFilter.q.toLowerCase();
    const list = cases.filter(c =>
      (homeFilter.status === 'all' || c.status === homeFilter.status || (homeFilter.status === 'unsolved' && !c.status)) &&
      (!q || (c.title + ' ' + c.description + ' ' + (c.category || '')).toLowerCase().includes(q))
    );
    document.getElementById('caseGrid').innerHTML = list.length
      ? `<div class="case-grid">${list.map(c => caseCard(c, numbers[c.id])).join('')}</div>`
      : `<div class="empty"><div class="big">◈</div><p>Nenhum caso encontrado.</p></div>`;
  }

  document.getElementById('searchInput').oninput = e => { homeFilter.q = e.target.value; render(); };
  document.getElementById('statusFilter').onchange = e => { homeFilter.status = e.target.value; render(); };

  // Sidebar scroll
  document.querySelectorAll('.sn-item[data-scroll]').forEach(el =>
    el.onclick = e => {
      e.preventDefault();
      const target = document.getElementById(el.dataset.scroll);
      if (target) target.scrollIntoView({ behavior: 'smooth' });
      document.querySelectorAll('.sn-item').forEach(x => x.classList.remove('active'));
      el.classList.add('active');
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
