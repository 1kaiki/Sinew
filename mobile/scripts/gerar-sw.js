// Gera dist/sw.js depois do build web: o service worker que guarda o app no
// aparelho para ele abrir e funcionar sem internet (a versão do iPhone é a
// web instalada na Tela de Início). Os dados ficam no Firestore offline
// (IndexedDB) e no AsyncStorage; aqui é só o código e os arquivos do app.
//
// Cada build tem uma versão nova (hash da lista de arquivos), então o
// aparelho troca o cache quando há deploy novo.

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const DIST = path.join(__dirname, '../dist');
const FORA = new Set(['metadata.json', 'sw.js']);

// Fotos dos exercícios (5 MB): ficam fora do pacote. O aparelho baixa só as
// que aparecem e guarda num cache próprio, que não some a cada versão nova.
const PASTA_FOTOS = '/exercicios';

function listar(dir, base = '') {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
    const rel = `${base}/${d.name}`;
    if (d.isDirectory()) return rel === PASTA_FOTOS ? [] : listar(path.join(dir, d.name), rel);
    return FORA.has(d.name) || d.name.endsWith('.map') ? [] : [rel];
  });
}

const arquivos = listar(DIST).sort();
const hash = crypto.createHash('sha1');
for (const f of arquivos) hash.update(f).update(fs.readFileSync(path.join(DIST, f)));
const versao = `sinew-${hash.digest('hex').slice(0, 12)}`;

const sw = `// GERADO por scripts/gerar-sw.js no build. Não edite à mão.
const VERSAO = ${JSON.stringify(versao)};
const FOTOS = 'fotos-exercicios-1';
const ARQUIVOS = ${JSON.stringify(['/', ...arquivos])};

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(VERSAO).then((c) => c.addAll(ARQUIVOS)).then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((nomes) => Promise.all(nomes.filter((n) => n.startsWith('sinew-') && n !== VERSAO).map((n) => caches.delete(n))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  // Firestore, login e funções são de outros domínios: o próprio Firebase cuida.
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;

  // Foto de exercício: a guardada; senão baixa e guarda (cache próprio).
  if (url.pathname.startsWith('${PASTA_FOTOS}/')) {
    e.respondWith(
      caches.open(FOTOS).then((c) =>
        c.match(req).then((guardada) => guardada || fetch(req).then((r) => (r.ok && c.put(req, r.clone()), r))),
      ),
    );
    return;
  }

  // Página (qualquer rota do app) e o index.html que o app confere para ver se
  // há versão nova: tenta a rede; sem internet, a cópia guardada.
  if (req.mode === 'navigate' || url.pathname === '/index.html' || url.pathname === '/') {
    e.respondWith(
      fetch(req)
        .then((r) => {
          if (r.ok) {
            const copia = r.clone();
            caches.open(VERSAO).then((c) => c.put('/index.html', copia));
          }
          return r;
        })
        .catch(() => caches.match('/index.html').then((r) => r || caches.match('/'))),
    );
    return;
  }

  // Arquivos do app (código, fontes, imagens): primeiro o que está guardado.
  e.respondWith(
    caches.match(req).then(
      (guardado) =>
        guardado ||
        fetch(req).then((r) => {
          if (r.ok) {
            const copia = r.clone();
            caches.open(VERSAO).then((c) => c.put(req, copia));
          }
          return r;
        }),
    ),
  );
});
`;
fs.writeFileSync(path.join(DIST, 'sw.js'), sw);
console.log(`dist/sw.js: ${arquivos.length} arquivos, versão ${versao}`);
