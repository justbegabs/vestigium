/* VESTIGIUM — sincronização automática com o GitHub
 * Observa mudanças nos arquivos e faz git add/commit/push.
 * Rode com: node sync.js   (ou INICIAR-SYNC.bat)
 */
'use strict';

const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const ROOT = __dirname;
const DEBOUNCE_MS = 10000; // espera 10s sem novas mudanças antes de enviar
const IGNORE = new Set(['.git', 'node_modules', 'data', '.env', '.env.example']);

let timer = null;
let syncing = false;
let queued = false;

function sh(cmd) {
  return execSync(cmd, { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'] }).toString().trim();
}

function sync() {
  if (syncing) { queued = true; return; }
  syncing = true;
  try {
    const status = sh('git status --porcelain');
    if (!status) { syncing = false; return; }
    console.log(`[${new Date().toLocaleTimeString('pt-BR')}] Enviando alterações para o GitHub...`);
    sh('git add -A');
    const files = status.split('\n').length;
    sh(`git -c user.name="Gabri" -c user.email="gabri@vestigium.local" commit -m "Auto-sync: ${files} arquivo(s) alterado(s)"`);
    sh('git push origin main');
    console.log('✓ Sincronizado com o GitHub.');
  } catch (e) {
    console.error('✗ Erro na sincronização:', e.message.slice(0, 200));
  }
  syncing = false;
  if (queued) { queued = false; schedule(); }
}

function schedule() {
  clearTimeout(timer);
  timer = setTimeout(sync, DEBOUNCE_MS);
}

function watch(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (IGNORE.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) watch(full);
    else if (entry.isFile()) fs.watch(full, { persistent: false }, schedule);
  }
}

console.log('Auto-sync ativo — alterações serão enviadas ao GitHub automaticamente.');
console.log('Aguarde ~10s após cada mudança. Ctrl+C para parar.');
watch(ROOT);
fs.watch(ROOT, (e, f) => { if (f && !IGNORE.has(f)) schedule(); });
