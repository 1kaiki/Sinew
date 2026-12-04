// Gera src/data/ibge.ts a partir da planilha oficial do IBGE:
// "Tabelas de Composição Nutricional dos Alimentos Consumidos no Brasil"
// (POF 2008-2009), Tabela 1: energia, macronutrientes e fibra por 100 g.
// Baixe tab01.zip em
// https://ftp.ibge.gov.br/Orcamentos_Familiares/Pesquisa_de_Orcamentos_Familiares_2008_2009/Tabelas_de_Composicao_Nutricional_dos_Alimentos_Consumidos_no_Brasil/
// e rode (o leitor de planilha não fica no projeto):
//   npm i --no-save xlsx@0.18.5 && node scripts/gerar-ibge.js caminho/tab01.xls

const fs = require('fs');
const path = require('path');
const XLSX = require('xlsx');

const arquivo = process.argv[2];
if (!arquivo) {
  console.error('Uso: node scripts/gerar-ibge.js caminho/tab01.xls');
  process.exit(1);
}

const planilha = XLSX.readFile(arquivo);
const linhas = XLSX.utils.sheet_to_json(planilha.Sheets[planilha.SheetNames[0]], { header: 1, raw: true });

// Categorias do IBGE nas categorias da TACO (data/taco.ts), para os filtros do app.
const CAT = {
  'Cereais e leguminosas': 1,
  'Hortaliças tuberosas': 2,
  'Farinhas, féculas e massas': 1,
  'Cocos, castanhas e nozes': 15,
  'Hortaliças folhosas, frutosas e outras': 2,
  Frutas: 3,
  'Açúcares e produtos de confeitaria': 10,
  'Sais e condimentos': 11,
  'Carnes e vísceras': 6,
  'Pescados e frutos do mar': 5,
  'Enlatados e conservas': 12,
  'Aves e ovos': 6,
  Laticínios: 7,
  Panificados: 1,
  'Carnes industrializadas': 12,
  'Bebidas não alcoólicas e infusões': 8,
  'Bebidas alcoólicas': 8,
  'Óleos e gorduras': 4,
  Miscelâneas: 13,
};

const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? Math.round(v * 10) / 10 : 0);

/** "Cru(a)" vira "cru" ou "crua" conforme o nome; "Grelhado(a)/brasa/churrasco" vira "grelhado". */
function preparo(txt, feminino) {
  const s = String(txt)
    .trim()
    .split('/')[0]
    .trim()
    .replace(/o\(a\)/g, feminino ? 'a' : 'o')
    .replace(/u\(a\)/g, feminino ? 'ua' : 'u');
  return s.charAt(0).toLowerCase() + s.slice(1);
}

/**
 * Nome para a tela e palavras extras para a busca. Listas entre parênteses
 * ("Arroz (polido, parboilizado, agulha, etc.)") saem do nome e vão para a busca.
 */
function limpar(nome) {
  let busca = '';
  const m = nome.match(/^(.*?)\s*\((.*)\)\s*(.*)$/);
  let exibir = nome;
  if (m) {
    const dentro = m[2];
    if (/etc\.?/.test(dentro) || dentro.split(',').length > 2) {
      busca = dentro.replace(/etc\.?/g, '').replace(/[´`']/g, '').replace(/[,\s]+$/, '');
      exibir = `${m[1]}${m[3] ? ` ${m[3]}` : ''}`;
    } else {
      exibir = `${m[1]}, ${dentro}${m[3] ? ` ${m[3]}` : ''}`;
    }
  }
  return { exibir: exibir.replace(/\s+/g, ' ').trim(), busca: busca.replace(/\s+/g, ' ').trim() };
}

let categoria = '';
const porCodigo = new Map();
for (const r of linhas.slice(4)) {
  if (typeof r[0] === 'string' && r.filter((x) => x != null).length === 1) {
    categoria = r[0].trim();
    continue;
  }
  if (typeof r[0] !== 'number' || typeof r[4] !== 'number') continue; // sem energia analisada
  const item = porCodigo.get(r[0]) ?? { cod: r[0], nome: String(r[1]).trim(), cat: categoria, preps: [] };
  item.preps.push({ cod: r[2], nome: String(r[3]).trim(), v: [num(r[4]), num(r[5]), num(r[7]), num(r[6]), num(r[8])] });
  porCodigo.set(r[0], item);
}

const saida = [];
for (const item of porCodigo.values()) {
  const { exibir, busca } = limpar(item.nome);
  const feminino = /a$/i.test(exibir.split(/[ ,]/)[0]);
  const cat = /^Ovo/i.test(exibir) ? 9 : CAT[item.cat] ?? 13;
  // Preparos com os mesmos valores viram um item só ("cru, cozido ou assado").
  const grupos = new Map();
  for (const p of item.preps) {
    const k = p.v.join('|');
    const g = grupos.get(k) ?? { v: p.v, preps: [] };
    g.preps.push(p);
    grupos.set(k, g);
  }
  for (const g of grupos.values()) {
    const nomes = g.preps.filter((p) => p.cod !== 99).map((p) => preparo(p.nome, feminino));
    const unicos = [...new Set(nomes)];
    const sufixo = grupos.size === 1 || unicos.length === 0 ? '' : unicos.length === 1 ? unicos[0] : `${unicos.slice(0, -1).join(', ')} ou ${unicos[unicos.length - 1]}`;
    const nome = sufixo ? `${exibir}, ${sufixo}` : exibir;
    const id = item.cod * 100 + g.preps[0].cod;
    saida.push([id, nome, cat, ...g.v, ...(busca ? [busca] : [])]);
  }
}

saida.sort((a, b) => a[1].localeCompare(b[1], 'pt-BR'));

const cabecalho = `// GERADO por scripts/gerar-ibge.js. Não edite à mão.
// Fonte: IBGE, Pesquisa de Orçamentos Familiares 2008-2009, "Tabelas de
// Composição Nutricional dos Alimentos Consumidos no Brasil" (2011), Tabela 1,
// valores por 100 g de parte comestível (ibge2011-composicao em data/evidence.ts).
// Os alimentos e preparos que os brasileiros relataram comer na pesquisa:
// complementa a TACO no diário de alimentos. Itens sem energia analisada ficam
// fora; outros campos sem valor viraram 0. Preparos com valores iguais foram
// juntados num item só.
// Formato: [id, nome, categoria (a da TACO), kcal, proteína, carboidrato,
// gordura, fibra, palavras extras para a busca]. id = código IBGE x 100 + preparo.

export type LinhaIbge = [number, string, number, number, number, number, number, number, string?];

export const IBGE: LinhaIbge[] = [
`;
const corpo = saida.map((x) => `  ${JSON.stringify(x)},`).join('\n');
const destino = path.join(__dirname, '..', 'src', 'data', 'ibge.ts');
fs.writeFileSync(destino, `${cabecalho}${corpo}\n];\n`);
console.log(`${saida.length} itens de ${porCodigo.size} alimentos em ${path.relative(process.cwd(), destino)}`);
