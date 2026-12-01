/* VESTIGIUM — site do jogador (common.js deve ser carregado antes) */
'use strict';

const app = document.getElementById('app');
let homeFilter = { q: '', status: 'all' };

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

      ${c.solution ? `
      <div class="guess-panel">
        <h3 class="section-title" style="margin-top:0">◈ Sua conclusão</h3>
        <p>Quem é o culpado? Digite o nome e confirme para verificar.</p>
        <div class="guess-row">
          <input class="search-input" id="guessInput" placeholder="Nome do culpado...">
          <button class="btn btn-primary" id="guessBtn">Verificar</button>
        </div>
        <div id="guessResult"></div>
      </div>` : ''}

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

  // Verificação de culpado
  const guessBtn = document.getElementById('guessBtn');
  if (guessBtn) guessBtn.onclick = () => {
    const g = document.getElementById('guessInput').value;
    const res = document.getElementById('guessResult');
    if (!g.trim()) return;
    const ok = normalize(g) === normalize(c.solution);
    res.innerHTML = ok
      ? `<div class="guess-ok">✓ Correto! <strong>${esc(c.solution)}</strong> é o culpado.<br><span style="font-size:.85rem">${esc(c.solutionNote || 'Caso encerrado. Excelente investigação.')}</span></div>`
      : `<div class="guess-fail">✕ Incorreto. Analise os vestígios novamente.</div>`;
  };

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

/* ============ PDF Export ============ */
async function exportPDF(c) {
  if (typeof jspdf === 'undefined') { toast('Biblioteca de PDF não carregada. Verifique sua conexão.'); return; }
  const { jsPDF } = jspdf;
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();
  const margin = 50;
  const maxW = pageW - margin * 2;
  let y = margin;

  const checkPage = need => { if (y + need > doc.internal.pageSize.getHeight() - margin) { doc.addPage(); y = margin; } };

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(22); doc.setTextColor(90, 84, 201);
  doc.text('VESTIGIUM — Caso para Investigação', margin, y); y += 30;

  doc.setFontSize(16); doc.setTextColor(30, 30, 30);
  doc.text(c.title, margin, y); y += 24;

  doc.setFont('helvetica', 'normal'); doc.setFontSize(10); doc.setTextColor(120);
  doc.text(`${c.free ? 'GRÁTIS' : 'PAGO — ' + fmtMoney(c.price)} · ${c.category || ''} · ${fmtDate(c.createdAt)}`, margin, y); y += 20;

  doc.setDrawColor(200); doc.line(margin, y, pageW - margin, y); y += 16;

  doc.setFontSize(11); doc.setTextColor(40);
  const lines = doc.splitTextToSize(c.description || '', maxW);
  for (const line of lines) {
    checkPage(14);
    doc.text(line, margin, y); y += 15;
  }
  y += 10;

  const images = (c.attachments || []).filter(isImage);
  const docsAtt = (c.attachments || []).filter(a => !isImage(a));

  if (images.length) {
    doc.setFont('helvetica', 'bold'); doc.setFontSize(13); doc.setTextColor(90, 84, 201);
    checkPage(30); doc.text('FOTOS ANEXADAS', margin, y); y += 18;
    doc.setFont('helvetica', 'normal'); doc.setFontSize(10); doc.setTextColor(60);
    for (const img of images) {
      try {
        const props = doc.getImageProperties(img.data);
        const ratio = props.width / props.height;
        let w = maxW, h = w / ratio;
        const maxH = 320;
        if (h > maxH) { h = maxH; w = h * ratio; }
        checkPage(h + 30);
        doc.addImage(img.data, 'JPEG', margin, y, w, h);
        y += h + 6;
        doc.setFontSize(9); doc.setTextColor(120);
        doc.text(img.name, margin, y); y += 16;
        doc.setFontSize(10); doc.setTextColor(60);
      } catch (e) { console.warn('Imagem não embutida:', img.name, e); }
    }
    y += 10;
  }

  if (docsAtt.length) {
    doc.setFont('helvetica', 'bold'); doc.setFontSize(13); doc.setTextColor(90, 84, 201);
    checkPage(30); doc.text('DOCUMENTOS E ANEXOS', margin, y); y += 18;
    doc.setFont('helvetica', 'normal'); doc.setFontSize(10); doc.setTextColor(40);
    for (const a of docsAtt) {
      checkPage(15);
      doc.text(`• ${a.name} (${fmtSize(a.size || 0)}, ${a.type || 'arquivo'})`, margin, y); y += 15;
      if (a.type === 'text/plain' || /\.txt$/i.test(a.name)) {
        try {
          const text = decodeURIComponent(a.data.split(',')[1] || '');
          const tlines = doc.splitTextToSize(text.slice(0, 4000), maxW - 20);
          for (const tl of tlines.slice(0, 40)) {
            checkPage(12);
            doc.setFontSize(9); doc.setTextColor(90);
            doc.text(tl, margin + 15, y); y += 11;
          }
          doc.setFontSize(10); doc.setTextColor(40);
        } catch {}
      }
      y += 6;
    }
  }

  doc.save(`vestigium-${c.id}.pdf`);
  toast('PDF gerado! Verifique seus downloads.');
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
  router();
})();
