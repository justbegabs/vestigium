/* VESTIGIUM — código compartilhado (API + utilitários + preview) */
'use strict';

const TOKENS_KEY = 'vestigium_tokens';
const SESSION_KEY = 'vestigium_session';

/* ============ Sessão do usuário ============ */
const getSessionToken = () => localStorage.getItem(SESSION_KEY);
const setSessionToken = t => t ? localStorage.setItem(SESSION_KEY, t) : localStorage.removeItem(SESSION_KEY);

function authHeaders() {
  const t = getSessionToken();
  return t ? { 'Authorization': `Bearer ${t}` } : {};
}

async function apiGetMe() {
  const r = await fetch('/api/me', { headers: authHeaders() });
  if (!r.ok) return null;
  return (await r.json()).user;
}

/* ============ API de casos ============ */
async function apiGetCases() {
  const r = await fetch('/api/cases', { headers: authHeaders() });
  if (!r.ok) throw new Error('Servidor indisponível');
  return r.json();
}

async function apiGetCase(id) {
  const token = getUnlockToken(id);
  const r = await fetch(`/api/cases/${encodeURIComponent(id)}${token ? `?token=${encodeURIComponent(token)}` : ''}`, { headers: authHeaders() });
  if (!r.ok) return null;
  return r.json();
}

async function adminFetch(pathname, method = 'GET', body) {
  const r = await fetch(pathname, {
    method,
    headers: {
      'Content-Type': 'application/json',
      'x-admin-token': sessionStorage.getItem('vestigium_admin_token') || ''
    },
    ...(body ? { body: JSON.stringify(body) } : {})
  });
  const data = await r.json().catch(() => ({}));
  if (r.status === 401) throw new Error('unauthorized');
  if (!r.ok) throw new Error(data.error || 'Erro no servidor');
  return data;
}

const apiAdminCases = () => adminFetch('/api/admin/cases');
const apiCreateCase = c => adminFetch('/api/admin/cases', 'POST', c);
const apiUpdateCase = (id, c) => adminFetch(`/api/admin/cases/${encodeURIComponent(id)}`, 'PUT', c);
const apiDeleteCase = id => adminFetch(`/api/admin/cases/${encodeURIComponent(id)}`, 'DELETE');

/* ============ Tokens de desbloqueio (compras) ============ */
function getUnlockTokens() {
  try { return JSON.parse(localStorage.getItem(TOKENS_KEY) || '{}'); } catch { return {}; }
}
function getUnlockToken(caseId) { return getUnlockTokens()[caseId] || null; }
function setUnlockToken(caseId, token) {
  const map = getUnlockTokens();
  map[caseId] = token;
  localStorage.setItem(TOKENS_KEY, JSON.stringify(map));
}
function isUnlocked(caseId) { return !!getUnlockToken(caseId); }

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
