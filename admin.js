/* VESTIGIUM — site de administração (common.js deve ser carregado antes) */
'use strict';

const app = document.getElementById('app');

/* ============ Auth ============ */
const isAdmin = () => !!sessionStorage.getItem('vestigium_admin_token');

async function checkAdminPassword(pw) {
  try {
    const r = await fetch('/api/admin-check', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: pw })
    });
    const data = await r.json();
    if (data.ok && data.token) {
      sessionStorage.setItem('vestigium_admin_token', data.token);
      return true;
    }
    return false;
  } catch {
    toast('Servidor indisponível. Rode node server.js.');
    return false;
  }
}

function viewLogin() {
  app.innerHTML = `
    <div class="form-card" style="max-width:420px">
      <h2>Acesso Restrito</h2>
      <p style="color:var(--text-muted);font-size:.9rem;margin-bottom:18px">Área de administração dos casos. Digite a senha de administrador.</p>
      <form id="adminLogin">
        <div class="form-group">
          <label>Senha</label>
          <input type="password" name="pw" required autofocus placeholder="••••••••">
        </div>
        <button type="submit" class="btn btn-primary btn-block">Entrar</button>
        <a href="/index.html" class="btn btn-ghost btn-block" style="margin-top:8px">Voltar ao site público</a>
      </form>
    </div>`;
  document.getElementById('adminLogin').onsubmit = async e => {
    e.preventDefault();
    const ok = await checkAdminPassword(new FormData(e.target).get('pw'));
    if (ok) { viewList(); toast('Acesso liberado.'); }
    else toast('Senha incorreta.');
  };
}

/* ============ Lista de casos ============ */
async function viewList() {
  let cases;
  try { cases = await apiAdminCases(); }
  catch (e) {
    if (e.message === 'unauthorized') { sessionStorage.removeItem('vestigium_admin_token'); viewLogin(); return; }
    app.innerHTML = `<div class="empty"><div class="big">◈</div><p>Servidor indisponível.</p></div>`;
    return;
  }
  cases.sort((a, b) => b.createdAt - a.createdAt);
  const numbers = caseNumbers(cases);

  app.innerHTML = `
    <section class="hero" style="padding-bottom:20px">
      <div class="panel-label">Administração</div>
      <h1 style="font-size:1.5rem">Gerenciar Casos</h1>
      <p>Publique, edite ou remova arquivos do sistema.</p>
    </section>
    <div style="display:flex;gap:10px;margin-bottom:18px;flex-wrap:wrap">
      <a class="btn btn-primary" href="#/novo">+ Publicar novo caso</a>
      <button class="btn btn-ghost" id="logoutBtn">Sair</button>
    </div>
    <div class="admin-list">
      ${cases.length ? cases.map(c => `
        <div class="admin-item">
          <div class="info">
            <div class="title"><span class="case-number" style="display:inline;margin-right:8px">${numbers[c.id]}</span>${esc(c.title)}</div>
            <div class="meta">
              ${statusBadge(c.status || 'unsolved')}
              ${c.free ? '<span class="badge badge-free">Grátis</span>' : `<span class="badge badge-paid">${fmtMoney(c.price)}</span>`}
              · ${(c.attachments || []).length} anexo(s) · ${fmtDate(c.createdAt)}
            </div>
          </div>
          <a class="btn btn-ghost btn-sm" href="/index.html#/caso/${c.id}" target="_blank">Ver</a>
          <a class="btn btn-ghost btn-sm" href="#/editar/${c.id}">✒ Editar</a>
          <button class="btn btn-danger btn-sm adm-del" data-id="${c.id}">✕</button>
        </div>`).join('')
      : `<div class="empty"><div class="big">◈</div><p>Nenhum caso publicado ainda.</p></div>`}
    </div>`;

  document.getElementById('logoutBtn').onclick = () => {
    sessionStorage.removeItem('vestigium_admin_token');
    location.hash = '';
    viewLogin();
    toast('Sessão encerrada.');
  };
  document.querySelectorAll('.adm-del').forEach(b => b.onclick = async () => {
    const c = cases.find(x => x.id === b.dataset.id);
    if (confirm(`Excluir "${c.title}" permanentemente?`)) {
      try {
        await apiDeleteCase(c.id);
        toast('Caso excluído.');
        viewList();
      } catch (e) { toast(e.message === 'unauthorized' ? 'Sessão expirada.' : 'Erro ao excluir.'); }
    }
  });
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
          <input name="title" required placeholder="Ex: O Último Álibi">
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
        <h3 class="section-title">Perguntas do enigma</h3>
        <p style="color:var(--text-muted);font-size:.85rem;margin-bottom:14px">
          Adicione quantas perguntas quiser — o jogador responde uma a uma e recebe a nota de resolução ao acertar.
        </p>
        <div id="qList"></div>
        <button type="button" class="btn btn-ghost" id="addQBtn" style="margin-bottom:20px">+ Adicionar pergunta</button>

        <h3 class="section-title">Anexos (fotos, PDFs, documentos)</h3>
        <div class="dropzone" id="dropzone">
          <div style="font-size:2rem;color:var(--accent-deep)">✦</div>
          <strong>Clique ou arraste arquivos aqui</strong>
          <p>Imagens, PDFs, documentos de texto — enviados ao servidor</p>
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

  // Perguntas dinâmicas
  function addQuestionRow(q = { question: '', answer: '', note: '' }) {
    const row = document.createElement('div');
    row.className = 'q-row';
    row.innerHTML = `
      <div class="q-fields">
        <input class="q-question" placeholder="Pergunta — Ex: Quem é o culpado?" value="${esc(q.question)}">
        <input class="q-answer" placeholder="Resposta esperada — Ex: Sr. Almeida" value="${esc(q.answer)}">
        <input class="q-note" placeholder="Nota exibida ao acertar (opcional)" value="${esc(q.note || '')}">
      </div>
      <button type="button" class="btn btn-danger btn-sm q-remove">✕</button>`;
    row.querySelector('.q-remove').onclick = () => row.remove();
    document.getElementById('qList').appendChild(row);
  }

  function collectQuestions() {
    return [...document.querySelectorAll('#qList .q-row')].map(r => ({
      question: r.querySelector('.q-question').value.trim(),
      answer: r.querySelector('.q-answer').value.trim(),
      note: r.querySelector('.q-note').value.trim()
    })).filter(q => q.question && q.answer);
  }

  document.getElementById('addQBtn').onclick = () => addQuestionRow();
  if (!isEdit) addQuestionRow(); // novo caso já começa com uma pergunta

  document.getElementById('caseForm').onsubmit = async e => {
    e.preventDefault();
    await editLoaded;
    const fd = new FormData(e.target);
    const free = fd.get('free') === 'on';
    const caseData = {
      title: fd.get('title').trim(),
      category: fd.get('category').trim(),
      price: free ? 0 : parseFloat(fd.get('price')) || 0,
      free,
      status: fd.get('status'),
      questions: collectQuestions(),
      description: fd.get('description').trim(),
      attachments: [...pendingFiles]
    };
    try {
      const saved = editId ? await apiUpdateCase(editId, caseData) : await apiCreateCase(caseData);
      location.hash = '#/';
      toast('Caso salvo com sucesso!');
    } catch (e2) {
      toast(e2.message === 'unauthorized' ? 'Sessão expirada — faça login novamente.' : 'Erro ao salvar.');
    }
  };

  if (isEdit) {
    editLoaded = apiAdminCases().then(cases => {
      const c = cases.find(x => x.id === editId);
      if (!c) { toast('Caso não encontrado.'); return; }
      const f = document.querySelector('#caseForm');
      f.title.value = c.title;
      f.category.value = c.category || '';
      f.price.value = c.price || 0;
      f.free.checked = c.free;
      f.status.value = c.status || 'unsolved';
      f.description.value = c.description || '';
      // Compat: migra solução única antiga para formato de perguntas
      const qs = (c.questions && c.questions.length)
        ? c.questions
        : (c.solution ? [{ question: 'Quem é o culpado?', answer: c.solution, note: c.solutionNote || '' }] : []);
      qs.forEach(q => addQuestionRow(q));
      pendingFiles = [...(c.attachments || [])];
      renderUploadList();
    }).catch(() => toast('Erro ao carregar caso.'));
  }
}

/* ============ Router ============ */
function router() {
  if (!isAdmin()) { viewLogin(); return; }
  const hash = location.hash || '#/';
  const mEdit = hash.match(/^#\/editar\/(.+)$/);
  if (mEdit) viewForm(mEdit[1]);
  else if (hash === '#/novo') viewForm(null);
  else viewList();
}

window.addEventListener('hashchange', router);
router();
