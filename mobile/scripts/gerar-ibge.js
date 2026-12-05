// Gera src/data/ibge.ts a partir da planilha oficial do IBGE:
// "Tabelas de Composição Nutricional dos Alimentos Consumidos no Brasil"
// (POF 2008-2009), Tabela 1: energia, macronutrientes e fibra por 100 g.
// Baixe tab01.zip em
// https://ftp.ibge.gov.br/Orcamentos_Familiares/Pesquisa_de_Orcamentos_Familiares_2008_2009/Tabelas_de_Composicao_Nutricional_dos_Alimentos_Consumidos_no_Brasil/
// e tabelamedidas_bd.zip ("Tabela de Medidas Referidas para os Alimentos
// Consumidos no Brasil", pasta Tabela_de_Medidas_Referidas_... ao lado) e rode
// (o leitor de planilha não fica no projeto):
//   npm i --no-save xlsx@0.18.5
//   node scripts/gerar-ibge.js caminho/tab01.xls caminho/tabelamedidas_bd.xls

const fs = require('fs');
const path = require('path');
const XLSX = require('xlsx');

const arquivo = process.argv[2];
const arquivoMedidas = process.argv[3];
if (!arquivo || !arquivoMedidas) {
  console.error('Uso: node scripts/gerar-ibge.js caminho/tab01.xls caminho/tabelamedidas_bd.xls');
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

// ---------- medidas caseiras ----------

const semAcento = (t) => String(t).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

// Nome de cada medida (singular, plural) na ordem em que aparecem no app:
// primeiro as que se contam (unidade, fatia, filé), depois copos, colheres e pratos.
const TIPOS = [
  ['UNIDADE', 'unidade', 'unidades'],
  ['UNIDADE PEQUENA', 'unidade pequena', 'unidades pequenas'],
  ['FATIA', 'fatia', 'fatias'],
  ['FILE', 'filé', 'filés'],
  ['BIFE', 'bife', 'bifes'],
  ['PEITO', 'peito', 'peitos'],
  ['COXA', 'coxa', 'coxas'],
  ['SOBRECOXA', 'sobrecoxa', 'sobrecoxas'],
  ['ASA', 'asa', 'asas'],
  ['POSTA', 'posta', 'postas'],
  ['COSTELA', 'costela', 'costelas'],
  ['ESPETINHO', 'espetinho', 'espetinhos'],
  ['ESPETO', 'espeto', 'espetos'],
  ['ESPIGA', 'espiga', 'espigas'],
  ['BOLA', 'bola', 'bolas'],
  ['BARRA', 'barra', 'barras'],
  ['TABLETE', 'tablete', 'tabletes'],
  ['PACOTE', 'pacote', 'pacotes'],
  ['POTE', 'pote', 'potes'],
  ['SACHE', 'sachê', 'sachês'],
  ['GOMO', 'gomo', 'gomos'],
  ['RODELA', 'rodela', 'rodelas'],
  ['FOLHA', 'folha', 'folhas'],
  ['PEDACO', 'pedaço', 'pedaços'],
  ['COPO AMERICANO', 'copo americano', 'copos americanos'],
  ['COPO MEDIO', 'copo médio', 'copos médios'],
  ['COPO GRANDE', 'copo grande', 'copos grandes'],
  ['COPO DE REQUEIJAO', 'copo de requeijão', 'copos de requeijão'],
  ['XICARA DE CHA', 'xícara de chá', 'xícaras de chá'],
  ['XICARA DE CAFE', 'xícara de café', 'xícaras de café'],
  ['CANECA', 'caneca', 'canecas'],
  ['TACA', 'taça', 'taças'],
  ['DOSE', 'dose', 'doses'],
  ['LATA (350 ML)', 'lata de 350 ml', 'latas de 350 ml'],
  ['LATA (269 ML)', 'lata de 269 ml', 'latas de 269 ml'],
  ['GARRAFA (600 ML)', 'garrafa de 600 ml', 'garrafas de 600 ml'],
  ['GARRAFA (500 ML)', 'garrafa de 500 ml', 'garrafas de 500 ml'],
  ['GARRAFA (1 L)', 'garrafa de 1 litro', 'garrafas de 1 litro'],
  ['GARRAFA (2 L)', 'garrafa de 2 litros', 'garrafas de 2 litros'],
  ['COLHER DE SOPA', 'colher de sopa', 'colheres de sopa'],
  ['COLHER DE SOBREMESA', 'colher de sobremesa', 'colheres de sobremesa'],
  ['COLHER DE CHA', 'colher de chá', 'colheres de chá'],
  ['COLHER DE ARROZ/SERVIR', 'colher de servir', 'colheres de servir'],
  ['CONCHA', 'concha', 'conchas'],
  ['ESCUMADEIRA', 'escumadeira', 'escumadeiras'],
  ['PEGADOR', 'pegador', 'pegadores'],
  ['TIGELA', 'tigela', 'tigelas'],
  ['PRATO DE SOBREMESA', 'prato de sobremesa', 'pratos de sobremesa'],
  ['PRATO RASO', 'prato raso', 'pratos rasos'],
  ['PRATO FUNDO', 'prato fundo', 'pratos fundos'],
];
const ORDEM = new Map(TIPOS.map(([k], i) => [k, i]));
// Recipientes valem quando a referência do IBGE é da mesma medida; as outras
// medidas só quando a referência é do próprio alimento (a "ponta de faca" da
// mussarela vem do requeijão, por exemplo, e fica de fora).
const RECIPIENTE = /^(COPO|XICARA|COLHER|CONCHA|ESCUMADEIRA|PEGADOR|PRATO|GARRAFA|LATA|CANECA|TIGELA|TACA|DOSE)/;
const MAX_MEDIDAS = 8;

const planMedidas = XLSX.readFile(arquivoMedidas);
const linhasMedidas = XLSX.utils
  .sheet_to_json(planMedidas.Sheets[planMedidas.SheetNames[0]], { header: 1, raw: true })
  .filter((r) => typeof r[0] === 'number' && typeof r[8] === 'number' && r[8] > 0);

/** medidas[código do alimento][código do preparo] = [[índice do tipo, gramas], ...] */
const medidas = new Map();
for (const r of linhasMedidas) {
  const tipo = String(r[5]).trim();
  const i = ORDEM.get(tipo);
  if (i === undefined) continue;
  const primeira = (t) => semAcento(t).split(/[^a-z]+/).filter(Boolean)[0] ?? '';
  const ref = primeira(r[10]);
  const alimento = primeira(r[1]);
  const textoRef = semAcento(r[10]);
  if (RECIPIENTE.test(tipo)) {
    // A referência tem que ser dessa medida mesmo ("Arroz - prato fundo raso"
    // não vale como caneca). Garrafa e lata já dizem o volume no nome.
    const chave = semAcento(tipo.split('/')[0]).trim();
    if (!/^(GARRAFA|LATA|DOSE)/.test(tipo) && !textoRef.includes(chave)) continue;
  } else if (ref && alimento && ref !== alimento && !semAcento(r[1]).includes(ref) && !textoRef.includes(alimento)) continue;
  const porPrep = medidas.get(r[0]) ?? new Map();
  const lista = porPrep.get(r[2]) ?? [];
  if (!lista.some(([t]) => t === i)) lista.push([i, Math.round(r[8] * 10) / 10]);
  porPrep.set(r[2], lista);
  medidas.set(r[0], porPrep);
}

/** Medidas de um alimento nos preparos dados; sem nenhuma, as de qualquer preparo dele. */
function medidasDe(cod, preps) {
  const porPrep = medidas.get(cod);
  if (!porPrep) return [];
  const juntar = (lista) => {
    const out = [];
    for (const [t, g] of lista) if (!out.some(([x]) => x === t)) out.push([t, g]);
    return out;
  };
  let lista = juntar(preps.flatMap((p) => porPrep.get(p) ?? []));
  if (!lista.length) lista = juntar([...porPrep.values()].flat());
  return lista.sort((a, b) => a[0] - b[0]).slice(0, MAX_MEDIDAS);
}

// Alimentos comuns da TACO (data/taco.ts, COMUNS e outros) ligados ao mesmo
// alimento do IBGE só para pegar as medidas; as calorias continuam as da TACO.
const TACO_PARA_IBGE = {
  1: 6300201, 3: 6300101, 7: 6500401, 52: 8001401, 53: 8000105, 70: 6703701, 78: 6700101, 88: 6400401, 91: 6400101,
  100: 6701704, 109: 6401201, 129: 6400601, 142: 6704001, 157: 6705101, 163: 6802701, 179: 6801101, 182: 6801101,
  214: 6801801, 222: 6803001, 226: 6803101, 239: 6805201, 260: 8400101, 261: 7901501, 277: 7703402, 319: 7703002,
  326: 7104301, 346: 7100201, 377: 7100501, 410: [7800302, ['FILE', 'BIFE', 'PEITO']], 432: 7103701, 448: 7901204, 449: 7901203, 461: 7902001,
  463: 7901803, 468: 7902901, 488: 7803301, 489: 7803301, 490: 7803301, 485: 7803501, 467: 7901701, 438: 8102901,
  439: 8102901, 471: 8501302, 8: 8002301, 9: 8004801, 10: 8004801, 13: 8002201, 99: 8002212, 39: 6504802, 507: 6901602, 533: 6902901, 557: 6301001, 561: 6303102, 567: 6303102, 589: 6600701,
};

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
  const cat = /^Ovos?(\s|,|$)/i.test(exibir) ? 9 : CAT[item.cat] ?? 13;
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
    const med = medidasDe(item.cod, g.preps.map((p) => p.cod));
    saida.push([id, nome, cat, ...g.v, busca, ...(med.length ? [med] : [])]);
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
// gordura, fibra, palavras extras para a busca, medidas]. id = código IBGE x 100 + preparo.
// Medidas caseiras: "Tabela de Medidas Referidas para os Alimentos Consumidos
// no Brasil" (IBGE, POF 2008-2009), como [índice em TIPOS_MEDIDA, gramas].

export type Medida = [number, number];
export type LinhaIbge = [number, string, number, number, number, number, number, number, string, Medida[]?];

export const IBGE: LinhaIbge[] = [
`;
const corpo = saida.map((x) => `  ${JSON.stringify(x)},`).join('\n');
const tipos = `/** Nome de cada medida: [singular, plural]. */\nexport const TIPOS_MEDIDA: [string, string][] = ${JSON.stringify(TIPOS.map(([, a, b]) => [a, b]))};\n`;
const daTaco = Object.entries(TACO_PARA_IBGE)
  .map(([taco, alvo]) => {
    // [código, tipos permitidos] quando só parte das medidas serve (peito de frango: sem coxa e asa).
    const [cod, so] = Array.isArray(alvo) ? alvo : [alvo, null];
    const m = medidasDe(cod, []).filter(([t]) => !so || so.includes(TIPOS[t][0]));
    return [Number(taco), m];
  })
  .filter(([, m]) => m.length);
const medTaco = `/** Medidas dos alimentos comuns da TACO (tacoId), tiradas do mesmo alimento no IBGE. */\nexport const MEDIDAS_TACO: Record<number, Medida[]> = {\n${daTaco.map(([k, m]) => `  ${k}: ${JSON.stringify(m)},`).join('\n')}\n};\n`;
const destino = path.join(__dirname, '..', 'src', 'data', 'ibge.ts');
fs.writeFileSync(destino, `${cabecalho}${corpo}\n];\n\n${tipos}\n${medTaco}`);
console.log(`${saida.length} itens de ${porCodigo.size} alimentos em ${path.relative(process.cwd(), destino)}`);
