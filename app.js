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
    title: 'O Assassinato da Dama de Prata',
    price: 0,
    free: true,
    category: 'Clássico',
    description: `Na noite de 14 de outubro de 1923, a socialite Helena Vasques foi encontrada morta em seu camarote particular durante um baile de caridade.\n\nA vítima foi esfaqueada com uma adaga de prata — peça que nunca foi encontrada. Três convidados estavam no corredor no momento do crime, mas todos alegam não ter visto nada.\n\n**Sua missão:** descubra quem é o culpado usando as pistas e documentos anexados.`,
    createdAt: now - 86400000 * 5,
    attachments: [
      { id: uid(), name: 'relatorio_policial.txt', type: 'text/plain', size: 420, data: dataURI('text/plain', 'RELATÓRIO POLICIAL — Caso 1923-014\n\nVítima: Helena Vasques, 34 anos.\nCausa: ferimento perfuro-inciso no tórax.\nArma provável: adaga de prata (não encontrada).\nSuspeitos presentes no corredor:\n- Sr. Almeida (marido)\n- Srta. Beatriz (irmã)\n- Dr. Fontoura (médico)\n\nObservação: o mordomo declara ter visto uma figura de capa no fim do corredor às 23h40.') },
      { id: uid(), name: 'pista_daga.txt', type: 'text/plain', size: 210, data: dataURI('text/plain', 'PISTA — A adaga de prata pertencia originalmente à família Vasques e foi dada de presente de casamento à vítima. O único que sabia do presente era o marido.') }
    ]
  });
  await dbPut('cases', {
    id: 'seed2',
    title: 'O Enigma do Farol Abandonado',
    price: 14.90,
    free: false,
    category: 'Moderno',
    description: `Em 2021, um pescador foi encontrado sem vida dentro do farol abandonado de Pedra Negra. Não há sinais de arrombamento e as portas estavam trancadas por dentro.\n\nO relatório toxicológico aponta para uma substância rara. Dois amigos da vítima tiveram acesso ao farol naquela noite.\n\n**Sua missão:** analise os laudos e descubra a verdade.`,
    createdAt: now - 86400000 * 2,
    attachments: [
      { id: uid(), name: 'laudo_toxicologico.txt', type: 'text/plain', size: 380, data: dataURI('text/plain', 'LAUDO TOXICOLÓGICO\n\nSubstância detectada: tetrodotoxina (toxina de baiacu).\nConcentração: letal.\nTempo estimado de ingestão: entre 21h e 23h.\nObservação: substância não é comercializada no Brasil; suspeita-se contrabando.') },
      { id: uid(), name: 'testemunha.txt', type: 'text/plain', size: 260, data: dataURI('text/plain', 'TESTEMUNHA — "Vi o André sozinho no farol por volta das 22h. Ele parecia nervoso e guardava algo no bolso. O Caio chegou depois, uns 40 minutos."') }
    ]
  });
}

function dataURI(mime, text) {
  return 'data:' + mime + ';charset=utf-8,' + encodeURIComponent(text);
}

/* ============ Views ============ */
const app = document.getElementById('app');

async function viewHome() {
  const cases = await dbGetAll('cases');
  cases.sort((a, b) => b.createdAt - a.createdAt);

  app.innerHTML = `
    <section class="hero">
      <img class="hero-sigil" src="assets/sigilo-1.jpg" alt="sigilo">
      <h1>ENIGMAS</h1>
      <div class="ornament">◇ ─── ◆ ─── ◇</div>
      <p>Casos de assassinato para investigar. Descubra o culpado.</p>
    </section>
    ${cases.length ? `<div class="case-grid">${cases.map(caseCard).join('')}</div>`
      : `<div class="empty"><div class="big">◈</div><p>Nenhum caso publicado ainda.</p><a class="btn btn-primary" href="#/novo" style="margin-top:16px">Criar primeiro caso</a></div>`}
  `;
}

function caseCard(c) {
  const cover = c.attachments?.find(a => isImage(a)) || c.attachments?.[0];
  const coverHtml = cover
    ? (isImage(cover) ? `<img src="${cover.data}" alt="">` : `<span class="glyph">✦</span>`)
    : '<span class="glyph">✦</span>';
  const badge = c.free
    ? '<span class="badge badge-free">Grátis</span>'
    : `<span class="badge badge-paid">${fmtMoney(c.price)}</span>`;
  return `
    <a class="case-card" href="#/caso/${c.id}">
      <div class="case-cover">${coverHtml}</div>
      <div class="case-body">
        <div class="case-title">${esc(c.title)}</div>
        <div class="case-excerpt">${esc((c.description || '').slice(0, 110))}…</div>
        <div class="case-meta">
          ${badge}
          <span class="case-date">${fmtDate(c.createdAt)}</span>
        </div>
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

  app.innerHTML = `
    <a class="back-link" href="#/">← Voltar aos casos</a>
    ${coverHtml}
    <div class="detail-header">
      <h1>${esc(c.title)}</h1>
      <div class="detail-meta">
        ${c.free ? '<span class="badge badge-free">Grátis</span>' : `<span class="badge badge-paid">${fmtMoney(c.price)}</span>`}
        · ${esc(c.category || 'Sem categoria')} · ${fmtDate(c.createdAt)} · ${attachments.length} anexo(s)
      </div>
    </div>
    <div class="detail-text">${locked ? esc((c.description || '').slice(0, 300)) + '…' : esc(c.description)}</div>

    ${locked ? `
      <div class="paywall">
        <img class="paywall-sigil" src="assets/sigilo-2.jpg" alt="sigilo">
        <h3>Conteúdo Selado</h3>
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
            <input name="category" placeholder="Ex: Clássico, Moderno...">
          </div>
          <div class="form-group">
            <label>Preço (R$)</label>
            <input name="price" type="number" step="0.01" min="0" value="0" placeholder="0,00">
          </div>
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
