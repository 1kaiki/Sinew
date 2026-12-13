// Gera os ícones e a tela de abertura a partir da logo do Sinew
// (assets/marca/logo.json: o "s" e a palavra "sinew" em Inter Black,
// convertidos em formas, mais a barra azul inclinada).
//
//   cd mobile && npm run icones
//
// Saídas:
//   assets/marca/sinew.svg, sinew-clara.svg, icone.svg   logo em vetor (para usar fora do app)
//   assets/icon.png                      iOS / geral (1024, fundo azul, sem transparência)
//   assets/android-icon-foreground.png   Android adaptativo: só o "s", dentro da área segura
//   assets/android-icon-background.png   Android adaptativo: fundo azul
//   assets/android-icon-monochrome.png   Android 13+ ícone temático
//   assets/splash-icon.png               tela de abertura ("s" branco, fundo transparente)
//   assets/favicon.png                   aba do navegador
//   public/apple-touch-icon.png          "Adicionar à Tela de Início" no iPhone
//   public/icon-192.png, icon-512.png    manifesto da versão web
//   ../watch/assets/common.*/icon.png    ícone redondo do relógio (248 px)
//   ../watch/assets/common.*/logo.png    "s" no quadrado azul, cabeçalho das telas do relógio
//   ../watch/assets/common.*/marca.png   palavra "sinew" branca, tela inicial do relógio
//   ../watch/assets/common.*/fechar*.png  botão de sair do treino (a fonte do relógio não tem o ✕)
//   ../watch/assets/common.*/ok*.png      check verde de confirmar a série

const fs = require('node:fs');
const path = require('node:path');
const { Resvg } = require('@resvg/resvg-js');
const L = require('../assets/marca/logo.json');

// Cores do tema Aço (docs/design.md).
const AZUL = '#2F5BFF';
const TINTA = '#121418';
const BRANCO = '#FFFFFF';

const barra = (b, cor) =>
  `<rect x="${b.cx - b.comp / 2}" y="${b.cy - b.esp / 2}" width="${b.comp}" height="${b.esp}" rx="${b.esp / 2}" fill="${cor}" transform="rotate(${b.ang} ${b.cx} ${b.cy})"/>`;

/** Palavra "sinew" com a barra no lugar do pingo do i. */
function palavra(cor) {
  const p = L.palavra;
  const m = 6;
  const topo = p.barra.cy - p.barra.esp - m;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-m} ${topo} ${p.largura + 2 * m} ${p.base - topo + m}"><path d="${p.d}" fill="${cor}"/>${barra(p.barra, AZUL)}</svg>`;
}

/**
 * Marca "s" numa caixa 100x100. `escala` encolhe a marca em volta do centro
 * (Android precisa caber no círculo seguro). `forma`: 'quadrado' | 'redondo' | null.
 */
function icone({ cor = BRANCO, fundo = AZUL, forma = 'quadrado', escala = 1 }) {
  const s = L.s;
  const o = L.icone;
  const k = o.alt / (s.y2 - s.y1);
  const tx = o.sx - ((s.x2 - s.x1) * k) / 2 - s.x1 * k;
  const ty = o.sy - ((s.y2 - s.y1) * k) / 2 - s.y1 * k;
  const bg = !fundo || !forma ? '' : forma === 'redondo' ? `<circle cx="50" cy="50" r="50" fill="${fundo}"/>` : `<rect width="100" height="100" fill="${fundo}"/>`;
  const marca = `<g transform="translate(${tx} ${ty}) scale(${k})"><path d="${s.d}" fill="${cor}"/></g>${barra({ cx: o.bx, cy: o.by, comp: o.bc, esp: o.be, ang: o.ang }, cor)}`;
  const c = 50 * (1 - escala);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">${bg}<g transform="translate(${c} ${c}) scale(${escala})">${marca}</g></svg>`;
}

const raiz = path.join(__dirname, '..');
function salvar(arquivo, conteudo) {
  const destino = path.join(raiz, arquivo);
  fs.mkdirSync(path.dirname(destino), { recursive: true });
  fs.writeFileSync(destino, conteudo);
  console.log('ok', arquivo);
}
const png = (svg, tam) => new Resvg(svg, { fitTo: { mode: 'width', value: tam } }).render().asPng();

salvar('assets/marca/sinew.svg', palavra(TINTA));
salvar('assets/marca/sinew-clara.svg', palavra(BRANCO));
salvar('assets/marca/icone.svg', icone({}));

// iOS aplica a máscara arredondada sozinho: quadrado cheio, sem transparência.
salvar('assets/icon.png', png(icone({}), 1024));
// Android recorta em círculo/gota; a área segura é o círculo central de 66%.
salvar('assets/android-icon-foreground.png', png(icone({ forma: null, escala: 0.72 }), 1024));
salvar('assets/android-icon-background.png', png(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"><rect width="1" height="1" fill="${AZUL}"/></svg>`, 1024));
salvar('assets/android-icon-monochrome.png', png(icone({ forma: null, escala: 0.72 }), 1024));
// Abertura: "s" branco sobre o fundo azul definido no app.json.
salvar('assets/splash-icon.png', png(icone({ forma: null }), 1024));
salvar('assets/favicon.png', png(icone({}).replace('<rect width="100" height="100"', '<rect width="100" height="100" rx="22"'), 48));
salvar('public/apple-touch-icon.png', png(icone({}), 180));
salvar('public/icon-192.png', png(icone({}), 192));
salvar('public/icon-512.png', png(icone({}), 512));
for (const pasta of ['common.s', 'common.r', 'common.b']) {
  salvar(`../watch/assets/${pasta}/icon.png`, png(icone({ forma: 'redondo' }), 248));
  salvar(`../watch/assets/${pasta}/logo.png`, png(icone({}).replace('<rect width="100" height="100"', '<rect width="100" height="100" rx="22"'), 32));
  salvar(`../watch/assets/${pasta}/marca.png`, png(palavra(BRANCO), 96));
  const fechar = (fundo) =>
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 46 46"><circle cx="23" cy="23" r="23" fill="${fundo}"/><path d="M16 16L30 30M30 16L16 30" stroke="#FFFFFF" stroke-width="3.2" stroke-linecap="round"/></svg>`;
  salvar(`../watch/assets/${pasta}/fechar.png`, png(fechar('#000000'), 46));
  salvar(`../watch/assets/${pasta}/fechar-press.png`, png(fechar('#3A3B40'), 46));
  // Check verde de confirmar a série (a fonte do relógio também não tem o ✓).
  const ok = (fundo) =>
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 90 90"><circle cx="45" cy="45" r="45" fill="${fundo}"/><path d="M27 46.5L39.5 59L63 33" fill="none" stroke="#000000" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  salvar(`../watch/assets/${pasta}/ok.png`, png(ok('#2BD38A'), 90));
  salvar(`../watch/assets/${pasta}/ok-press.png`, png(ok('#1FA56A'), 90));
}
