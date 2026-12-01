/* ENIGMAS — SPA de casos de assassinato com anexos e PDF */
'use strict';

const DB_NAME = 'enigmas_db';
const DB_VERSION = 1;
const UNLOCKED_KEY = 'enigmas_unlocked';

/* ============ IndexedDB ============ */
function openDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = e => {
      const db = e.target.result;
      if (!db.objectStoreNames.contains('cases')) {
        db.createObjectStore('cases', { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function dbGetAll(store) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, 'readonly');
    const req = tx.objectStore(store).getAll();
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function dbPut(store, item) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, 'readwrite');
    const req = tx.objectStore(store).put(item);
    req.onsuccess = () => resolve(item);
    req.onerror = () => reject(req.error);
  });
}

async function dbDelete(store, id) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, 'readwrite');
    const req = tx.objectStore(store).delete(id);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

/* ============ Util ============ */
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const fmtSize = b => b > 1048576 ? (b / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB';
const fmtDate = d => new Date(d).toLocaleDateString('pt-BR');
const fmtMoney = v => 'R$ ' + Number(v).toFixed(2).replace('.', ',');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function toast(msg) {
  const t = document.createElement('div');
  t.className = 'toast'; t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 3000);
}

function fileToDataURL(file) {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result);
    r.onerror = rej;
    r.readAsDataURL(file);
  });
}

function isImage(a) { return a.type && a.type.startsWith('image/'); }
function isPdf(a) { return a.type === 'application/pdf' || /\.pdf$/i.test(a.name); }

function getUnlocked() {
  try { return JSON.parse(localStorage.getItem(UNLOCKED_KEY) || '[]'); } catch { return []; }
}
function isUnlocked(id) { return getUnlocked().includes(id); }
function unlockCase(id) {
  const arr = getUnlocked();
  if (!arr.includes(id)) { arr.push(id); localStorage.setItem(UNLOCKED_KEY, JSON.stringify(arr)); }
}

/* ============ Seed ============ */
async function seedIfEmpty() {
  const cases = await dbGetAll('cases');
  if (cases.length) return;
  const now = Date.now();
  await dbPut('cases', {
    id: 'seed1',
    title: 'O Último Álibi',
    price: 0,
    free: true,
    category: 'Homicídio',
    status: 'unsolved',
    description: `Fragmentos de uma história inconclusiva.\n\nO suspeito apresentou três versões diferentes do mesmo álibi em depoimentos separados por apenas 40 minutos. A única testemunha confirma uma das versões — mas não deveria poder ter visto nada.\n\nReconstrua a linha do tempo e encontre a contradição.`,
    createdAt: now - 86400000 * 6,
    attachments: [
      { id: uid(), name: 'depoimento_1.txt', type: 'text/plain', size: 300, data: dataURI('text/plain', 'DEPOIMENTO #1 — "Eu estava no teatro das 20h às 23h. Vi a peça inteira. Tenho o ingresso comigo."') },
      { id: uid(), name: 'depoimento_2.txt', type: 'text/plain', size: 300, data: dataURI('text/plain', 'DEPOIMENTO #2 — "Cheguei ao teatro às 20h30. Perdi o começo da peça porque o trânsito estava parado."') }
    ]
  });
  await dbPut('cases', {
    id: 'seed2',
    title: 'Quarto 07',
    price: 9.90,
    free: false,
    category: 'Quarto trancado',
    status: 'progress',
    description: `Um ambiente. Diversas inconsistências.\n\nO corpo foi encontrado no quarto 07 do hotel decaído. Porta trancada por dentro, janelas lacradas. Ainda assim, alguém saiu — ou nunca entrou.\n\nAnalise a planta e os registros para resolver.`,
    createdAt: now - 86400000 * 4,
    attachments: [
      { id: uid(), name: 'registro_hotel.txt', type: 'text/plain', size: 250, data: dataURI('text/plain', 'REGISTRO DO HOTEL — Quarto 07 ocupado por "Sr. Ninguém" (documento falso). Pagamento em dinheiro. Último serviço de quarto: 19h40.') }
    ]
  });
  await dbPut('cases', {
    id: 'seed3',
    title: 'Vozes no Arquivo',
    price: 0,
    free: true,
    category: 'Evidência sonora',
    status: 'solved',
    description: `Mensagens que revelam mais do que parecem.\n\nTrês gravações recuperadas de um celular danificado. A voz da vítima fala de "encontros" e de alguém que "sabia demais".\n\nCaso resolvido — confira a resolução nos anexos.`,
    createdAt: now - 86400000 * 2,
    attachments: [
      { id: uid(), name: 'transcricao.txt', type: 'text/plain', size: 320, data: dataURI('text/plain', 'TRANSCRIÇÃO — Áudio 03\n\n"...ele descobriu o que eu fazia no depósito. Se ele abrir a boca, eu perco tudo. Amanhã eu resolvo isso."') }
    ]
  });
  await dbPut('cases', {
    id: 'seed4',
    title: 'Sem Testemunhas',
    price: 14.90,
    free: false,
    category: 'Homicídio',
    status: 'unsolved',
    description: `Quatro relatos. Uma verdade.\n\nQuatro moradores do prédio alegam não ter visto nada — mas cada um descreve um detalhe impossível de conhecer sem ter estado na cena.\n\nCruze os depoimentos e descubra quem mente.`,
    createdAt: now - 86400000,
    attachments: []
  });
}

function dataURI(mime, text) {
  return 'data:' + mime + ';charset=utf-8,' + encodeURIComponent(text);
}

/* ============ Views ============ */
const app = document.getElementById('app');

const STATUS = {
  unsolved: { label: 'Unsolved', cls: 'badge-unsolved' },
  progress: { label: 'In Progress', cls: 'badge-progress' },
  solved: { label: 'Solved', cls: 'badge-solved' }
};
const statusBadge = s => STATUS[s] ? `<span class="badge ${STATUS[s].cls}">${STATUS[s].label}</span>` : '';

let homeFilter = { q: '', status: 'all' };

async function viewHome() {
  const cases = await dbGetAll('cases');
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

// Numeração CASE 001, 002... baseada na ordem de criação
function caseNumbers(cases) {
  const sorted = [...cases].sort((a, b) => a.createdAt - b.createdAt);
  const map = {};
  sorted.forEach((c, i) => { map[c.id] = 'CASE ' + String(i + 1).padStart(3, '0'); });
  return map;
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

async function viewCase(id) {
  const cases = await dbGetAll('cases');
  const c = cases.find(x => x.id === id);
  if (!c) { app.innerHTML = `<div class="empty"><div class="big">◈</div><p>Caso não encontrado.</p><a class="btn btn-ghost" href="#/" style="margin-top:14px">Voltar</a></div>`; return; }

  const unlocked = isUnlocked(c.id);
  const locked = !c.free && !unlocked;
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
        <p class="locked-note">Pagamento simulado — integração real requer gateway (Stripe, Mercado Pago etc.)</p>
      </div>` : `
      <div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:10px">
        <button class="btn btn-primary" id="pdfBtn">✦ Baixar PDF do caso</button>
        <a class="btn btn-ghost" href="#/editar/${c.id}">✒ Editar caso</a>
        <button class="btn btn-danger" id="delBtn">✕ Excluir</button>
      </div>

      ${images.length ? `<h3 class="section-title">◈ Fotos (${images.length})</h3><div class="attach-grid">
        ${images.map(a => `
          <div class="attach-item">
            <img src="${a.data}" alt="${esc(a.name)}">
            <div class="attach-info">
              <div class="attach-name">${esc(a.name)}</div>
              <div class="attach-size">${fmtSize(a.size || 0)}</div>
              <div class="attach-actions"><a class="btn btn-ghost btn-sm" href="${a.data}" download="${esc(a.name)}">Baixar</a></div>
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
              <a class="btn btn-ghost btn-sm" href="${a.data}" download="${esc(a.name)}">Baixar</a>
            </div>`).join('')}
        </div>` : ''}
    `}
  `;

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
        location.href = data.init_point; // Checkout Pro do Mercado Pago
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

  // Retorno do checkout do Mercado Pago (?payment=...&payment_id=...)
  if (pendingPayment && pendingPayment.payment_id) {
    const { payment_id, status } = pendingPayment;
    pendingPayment = null;
    if (status === 'success' || status === 'pending') {
      try {
        const r = await fetch(`/api/verify?payment_id=${encodeURIComponent(payment_id)}`);
        const v = await r.json();
        if (v.approved && v.caseId === c.id) {
          unlockCase(c.id);
          toast('Pagamento aprovado! Caso desbloqueado.');
        } else {
          toast('Pagamento não aprovado (' + (v.status || 'pendente') + ').');
        }
      } catch { toast('Não foi possível confirmar o pagamento.'); }
      viewCase(id); // re-render já desbloqueado
      return;
    } else if (status === 'failure') {
      toast('Pagamento cancelado ou recusado.');
    }
  }

  const pdfBtn = document.getElementById('pdfBtn');
  if (pdfBtn) pdfBtn.onclick = () => exportPDF(c);

  const delBtn = document.getElementById('delBtn');
  if (delBtn) delBtn.onclick = async () => {
    if (confirm('Excluir este caso permanentemente?')) {
      await dbDelete('cases', c.id);
      location.hash = '#/';
      toast('Caso excluído.');
    }
  };
}

/* ============ Form (novo / editar) ============ */
let pendingFiles = [];
let editLoaded = Promise.resolve();

function viewForm(editId) {
  pendingFiles = [];
  editLoaded = Promise.resolve();
  const isEdit = !!editId;
  app.innerHTML = `
    <div class="form-card">
      <h2>${isEdit ? '✒ Editar caso' : '+ Publicar novo caso'}</h2>
      <form id="caseForm">
        <div class="form-group">
          <label>Título do caso *</label>
          <input name="title" required placeholder="Ex: O Assassinato da Dama de Prata">
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>Categoria</label>
            <input name="category" placeholder="Ex: Homicídio, Quarto trancado...">
          </div>
          <div class="form-group">
            <label>Preço (R$)</label>
            <input name="price" type="number" step="0.01" min="0" value="0" placeholder="0,00">
          </div>
        </div>
        <div class="form-group">
          <label>Status da investigação</label>
          <select name="status">
            <option value="unsolved">Não resolvido</option>
            <option value="progress">Em andamento</option>
            <option value="solved">Resolvido</option>
          </select>
        </div>
        <div class="form-group checkbox-group">
          <input type="checkbox" name="free" id="freeCheck" checked>
          <label for="freeCheck" style="margin:0">Caso gratuito</label>
        </div>
        <div class="form-group">
          <label>Descrição / enigma *</label>
          <textarea name="description" required placeholder="Descreva o caso, as circunstâncias do crime e o mistério a ser resolvido..."></textarea>
        </div>

        <h3 class="section-title">Anexos (fotos, PDFs, documentos)</h3>
        <div class="dropzone" id="dropzone">
          <div style="font-size:2rem;color:var(--accent-deep)">✦</div>
          <strong>Clique ou arraste arquivos aqui</strong>
          <p>Imagens, PDFs, documentos de texto — tudo salvo no navegador</p>
          <input type="file" id="fileInput" multiple hidden>
        </div>
        <div class="upload-list" id="uploadList"></div>

        <button type="submit" class="btn btn-primary btn-block">${isEdit ? 'Salvar alterações' : 'Publicar caso'}</button>
        <a href="#/" class="btn btn-ghost btn-block" style="margin-top:8px">Cancelar</a>
      </form>
    </div>`;

  const dz = document.getElementById('dropzone');
  const fi = document.getElementById('fileInput');
  dz.onclick = () => fi.click();
  dz.ondragover = e => { e.preventDefault(); dz.classList.add('dragover'); };
  dz.ondragleave = () => dz.classList.remove('dragover');
  dz.ondrop = e => { e.preventDefault(); dz.classList.remove('dragover'); addFiles(e.dataTransfer.files); };
  fi.onchange = () => addFiles(fi.files);

  async function addFiles(files) {
    for (const f of files) {
      pendingFiles.push({ id: uid(), name: f.name, type: f.type, size: f.size, data: await fileToDataURL(f) });
    }
    renderUploadList();
  }

  function renderUploadList() {
    document.getElementById('uploadList').innerHTML = pendingFiles.map((f, i) => `
      <div class="upload-item">
        <span>${isImage(f) ? '◆' : isPdf(f) ? '◇' : '◈'}</span>
        <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(f.name)}</span>
        <span style="color:var(--text-muted);font-size:.8rem">${fmtSize(f.size)}</span>
        <button type="button" class="remove" data-i="${i}">✕</button>
      </div>`).join('');
    document.querySelectorAll('.upload-item .remove').forEach(b =>
      b.onclick = () => { pendingFiles.splice(+b.dataset.i, 1); renderUploadList(); });
  }

  document.getElementById('caseForm').onsubmit = async e => {
    e.preventDefault();
    await editLoaded;
    const fd = new FormData(e.target);
    const free = fd.get('free') === 'on';
    const caseData = {
      id: editId || uid(),
      title: fd.get('title').trim(),
      category: fd.get('category').trim(),
      price: free ? 0 : parseFloat(fd.get('price')) || 0,
      free,
      status: fd.get('status'),
      description: fd.get('description').trim(),
      createdAt: editId ? (await dbGetAll('cases')).find(c => c.id === editId)?.createdAt || Date.now() : Date.now(),
      attachments: [...pendingFiles]
    };
    await dbPut('cases', caseData);
    location.hash = '#/caso/' + caseData.id;
    toast('Caso publicado com sucesso!');
  };

  if (isEdit) {
    editLoaded = dbGetAll('cases').then(cases => {
      const c = cases.find(x => x.id === editId);
      if (!c) return;
      const f = document.querySelector('#caseForm');
      f.title.value = c.title;
      f.category.value = c.category || '';
      f.price.value = c.price || 0;
      f.free.checked = c.free;
      f.status.value = c.status || 'unsolved';
      f.description.value = c.description || '';
      pendingFiles = [...(c.attachments || [])];
      renderUploadList();
    });
  }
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
  doc.setFontSize(22); doc.setTextColor(180, 140, 20);
  doc.text('ENIGMAS — Caso para Investigação', margin, y); y += 30;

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
    doc.setFont('helvetica', 'bold'); doc.setFontSize(13); doc.setTextColor(180, 140, 20);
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
    doc.setFont('helvetica', 'bold'); doc.setFontSize(13); doc.setTextColor(180, 140, 20);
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

  doc.save(`enigmas-${c.id}.pdf`);
  toast('PDF gerado! Verifique seus downloads.');
}

/* ============ Router ============ */
let pendingPayment = null;

function router() {
  let hash = location.hash || '#/';
  // Separa query params que o Mercado Pago adiciona ao voltar (?payment=...&payment_id=...)
  const qi = hash.indexOf('?');
  if (qi !== -1) {
    const params = new URLSearchParams(hash.slice(qi + 1));
    pendingPayment = { status: params.get('payment'), payment_id: params.get('payment_id') };
    hash = hash.slice(0, qi);
  }
  const mCase = hash.match(/^#\/caso\/(.+)$/);
  const mEdit = hash.match(/^#\/editar\/(.+)$/);
  if (mCase) viewCase(mCase[1]);
  else if (mEdit) viewForm(mEdit[1]);
  else if (hash === '#/novo') viewForm(null);
  else viewHome();
}

window.addEventListener('hashchange', router);

(async () => {
  await seedIfEmpty();
  router();
})();
