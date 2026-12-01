/* VESTIGIUM — código compartilhado (IndexedDB, utilitários, preview) */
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
const normalize = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();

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

function dataURI(mime, text) {
  return 'data:' + mime + ';charset=utf-8,' + encodeURIComponent(text);
}

function getUnlocked() {
  try { return JSON.parse(localStorage.getItem(UNLOCKED_KEY) || '[]'); } catch { return []; }
}
function isUnlocked(id) { return getUnlocked().includes(id); }
function unlockCase(id) {
  const arr = getUnlocked();
  if (!arr.includes(id)) { arr.push(id); localStorage.setItem(UNLOCKED_KEY, JSON.stringify(arr)); }
}

/* ============ Status / numeração ============ */
const STATUS = {
  unsolved: { label: 'Unsolved', cls: 'badge-unsolved' },
  progress: { label: 'In Progress', cls: 'badge-progress' },
  solved: { label: 'Solved', cls: 'badge-solved' }
};
const statusBadge = s => STATUS[s] ? `<span class="badge ${STATUS[s].cls}">${STATUS[s].label}</span>` : '';

function caseNumbers(cases) {
  const sorted = [...cases].sort((a, b) => a.createdAt - b.createdAt);
  const map = {};
  sorted.forEach((c, i) => { map[c.id] = 'CASE ' + String(i + 1).padStart(3, '0'); });
  return map;
}

/* ============ Preview de anexos (modal) ============ */
function dataURLToBlob(dataUrl) {
  const [head, body] = dataUrl.split(',');
  const mime = (head.match(/data:(.*?);/) || [])[1] || 'application/octet-stream';
  if (head.includes('base64')) {
    const bin = atob(body);
    const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    return new Blob([arr], { type: mime });
  }
  return new Blob([decodeURIComponent(body)], { type: mime });
}

function previewAttachment(a) {
  let content;
  const isText = a.type === 'text/plain' || /\.txt$/i.test(a.name) || a.type?.startsWith('text/');

  if (isImage(a)) {
    content = `<img class="preview-img" src="${a.data}" alt="${esc(a.name)}">`;
  } else if (isText) {
    let text;
    try { text = a.data.includes('base64') ? atob(a.data.split(',')[1]) : decodeURIComponent(a.data.split(',')[1]); }
    catch { text = '(não foi possível decodificar)'; }
    content = `<pre class="preview-text">${esc(text)}</pre>`;
  } else {
    const blobUrl = URL.createObjectURL(dataURLToBlob(a.data));
    content = `<iframe class="preview-frame" src="${blobUrl}" title="${esc(a.name)}"></iframe>`;
  }

  const modal = document.createElement('div');
  modal.className = 'modal-backdrop';
  modal.innerHTML = `
    <div class="modal">
      <div class="modal-head">
        <span class="modal-title">${esc(a.name)}</span>
        <button class="modal-close">✕</button>
      </div>
      <div class="modal-body">${content}</div>
    </div>`;
  document.body.appendChild(modal);
  const close = () => modal.remove();
  modal.querySelector('.modal-close').onclick = close;
  modal.onclick = e => { if (e.target === modal) close(); };
  document.addEventListener('keydown', function esc2(e) {
    if (e.key === 'Escape') { close(); document.removeEventListener('keydown', esc2); }
  });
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
    solution: 'Testemunha',
    solutionNote: 'A testemunha "confirmou" uma versão que não poderia ter presenciado — ela estava na cena, não do lado de fora. Ela é a cúmplice.',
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
    solution: 'Camareira',
    solutionNote: 'A camareira tinha a cópia da chave mestra e entrou antes do check-in. "Sr. Ninguém" já estava morto quando a porta foi trancada por dentro.',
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
    solution: 'O sócio',
    solutionNote: 'O sócio da vítima era quem "sabia demais" sobre o depósito. O áudio 03 gravou a própria confissão.',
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
    solution: 'Moradora do 302',
    solutionNote: 'A moradora do 302 descreveu o cheiro de perfume na cena — algo que só quem entrou no apartamento saberia.',
    description: `Quatro relatos. Uma verdade.\n\nQuatro moradores do prédio alegam não ter visto nada — mas cada um descreve um detalhe impossível de conhecer sem ter estado na cena.\n\nCruze os depoimentos e descubra quem mente.`,
    createdAt: now - 86400000,
    attachments: []
  });
}
