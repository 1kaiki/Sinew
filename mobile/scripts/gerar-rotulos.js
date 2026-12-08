// Gera src/data/rotulos.ts: produtos de marca vendidos no Brasil (La Creme,
// Milka, Toblerone, biscoitos, iogurtes...) com a tabela nutricional do
// rótulo, a partir do arquivo completo da Open Food Facts (base aberta,
// licença ODbL: https://world.openfoodfacts.org/data). Fonte no app:
// rotulos-off em data/evidence.ts.
//
// Rode: node scripts/gerar-rotulos.js      (precisa de internet)
// O arquivo tem cerca de 1,5 GB compactado: o script lê em fluxo e só guarda
// os produtos do Brasil, sem salvar o arquivo no disco. Leva alguns minutos.

const fs = require('fs');
const https = require('https');
const path = require('path');
const readline = require('readline');
const zlib = require('zlib');

const URL_CSV = 'https://static.openfoodfacts.org/data/en.openfoodfacts.org.products.csv.gz';
const AGENTE = 'SinewApp/1.0 (app de codigo aberto)';

// Categorias da Open Food Facts nas categorias do app (data/taco.ts).
const REGRAS = [
  [/beverages|drinks|sodas|juices|waters|energy-drinks|beers|wines/, 8],
  [/chocolates|candies|confectioner|sweets|biscuits|cookies|cakes|desserts|ice-creams|sugars|jams|spreads|wafers/, 10],
  [/dairies|cheeses|yogurts|milks|creams|butters/, 7],
  [/meats|sausages|hams|poultry|chickens/, 6],
  [/fishes|seafood|tunas|sardines/, 5],
  [/breads|cereals|pastas|rices|flours|breakfast|granola|oats|crackers|toasts/, 1],
  [/fruits/, 3],
  [/vegetables/, 2],
  [/oils|fats|margarines/, 4],
  [/nuts|seeds|peanuts/, 15],
  [/legumes|beans/, 14],
  [/eggs/, 9],
];
function categoria(tags) {
  for (const [re, cat] of REGRAS) if (re.test(tags)) return cat;
  return 12; // Industrializados
}

const n1 = (v) => Math.round(Number(v) * 10) / 10;
const limpar = (s) => String(s || '').replace(/\s+/g, ' ').trim();

function abrir(url, cb) {
  https.get(url, { headers: { 'User-Agent': AGENTE } }, (res) => {
    if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) return abrir(res.headers.location, cb);
    if (res.statusCode !== 200) throw new Error(`HTTP ${res.statusCode}`);
    cb(res);
  });
}

abrir(URL_CSV, (res) => {
  const linhasCsv = readline.createInterface({ input: res.pipe(zlib.createGunzip()), crlfDelay: Infinity });
  let col = null;
  let lidas = 0;
  const vistos = new Set();
  const saida = [];
  linhasCsv.on('line', (linha) => {
    const v = linha.split('\t');
    if (!col) {
      col = Object.fromEntries(v.map((nome, i) => [nome, i]));
      return;
    }
    if (++lidas % 500000 === 0) console.log(`${lidas} produtos lidos, ${saida.length} do Brasil`);
    if (!(v[col.countries_tags] || '').includes('en:brazil')) return;
    const kcal = Number(v[col['energy-kcal_100g']]);
    const prot = Number(v[col.proteins_100g]);
    const carb = Number(v[col.carbohydrates_100g]);
    const gord = Number(v[col.fat_100g]);
    const nome = limpar(v[col.product_name]);
    const marca = limpar((v[col.brands] || '').split(',')[0]);
    if (!nome || nome.length < 3 || ![kcal, prot, carb, gord].every((x) => Number.isFinite(x) && v.length > 10)) return;
    if (v[col['energy-kcal_100g']] === '' || v[col.proteins_100g] === '' || v[col.carbohydrates_100g] === '' || v[col.fat_100g] === '') return;
    if (kcal < 0 || kcal > 950 || prot < 0 || carb < 0 || gord < 0 || prot + carb + gord > 101) return;
    // Calorias coerentes com os macros (4/4/9), com folga para fibra, álcool e arredondamento.
    const conta = prot * 4 + carb * 4 + gord * 9;
    if (Math.abs(conta - kcal) > Math.max(30, kcal * 0.3)) return;
    const chave = `${nome.toLowerCase()}|${marca.toLowerCase()}`;
    if (vistos.has(chave)) return;
    vistos.add(chave);
    const porcao = Number(v[col.serving_quantity]);
    const cat = categoria(v[col.categories_tags] || '');
    const liquido = cat === 8 ? 1 : 0;
    saida.push([nome, marca, cat, n1(kcal), n1(prot), n1(carb), n1(gord), n1(Number(v[col.fiber_100g]) || 0), porcao > 0 && porcao < 2000 ? n1(porcao) : 0, liquido]);
  });
  linhasCsv.on('close', () => {
    saida.sort((a, b) => a[0].localeCompare(b[0], 'pt-BR'));
    const out =
      '// GERADO por scripts/gerar-rotulos.js a partir da Open Food Facts (ODbL).\n' +
      '// Não edite à mão: rode o script de novo.\n' +
      '// Produtos de marca vendidos no Brasil, valores do rótulo por 100 g (ou 100 ml).\n' +
      '// [nome, marca, categoria, kcal, proteína, carboidrato, gordura, fibra, porção do rótulo em g (0 = sem), líquido (1/0)]\n\n' +
      'export type LinhaRotulo = [string, string, number, number, number, number, number, number, number, number];\n\n' +
      'export const ROTULOS: LinhaRotulo[] = [\n' +
      saida.map((l) => '  ' + JSON.stringify(l)).join(',\n') +
      '\n];\n';
    fs.writeFileSync(path.join(__dirname, '../src/data/rotulos.ts'), out);
    console.log(`src/data/rotulos.ts: ${saida.length} produtos (de ${lidas} lidos)`);
  });
});
