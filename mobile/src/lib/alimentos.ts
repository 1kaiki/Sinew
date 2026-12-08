import { IBGE, MEDIDAS_TACO, TIPOS_MEDIDA, type Medida } from '@/data/ibge';
import { ROTULOS } from '@/data/rotulos';
import { COMUNS, FOODS, type Food } from '@/data/taco';

// Todos os alimentos do diário: a TACO (taco2011), a tabela do IBGE dos
// alimentos consumidos no Brasil (ibge2011-composicao), que traz pratos,
// pães, industrializados e preparos (frito, grelhado, ensopado...), e os
// produtos de marca com o valor do rótulo (rotulos-off), pedido do Kaiki. O cardápio da IA continua só com a TACO
// (FOODS com cardapio), igual ao backend.
// Só no app: o backend não precisa da tabela do IBGE (o diário é calculado aqui).

/** Medida caseira: "unidade" = 50 g (IBGE, medidas referidas). */
export interface MedidaCaseira {
  nome: string;
  plural: string;
  gramas: number;
}

export interface Alimento extends Food {
  fonte: 'taco' | 'ibge' | 'rotulo';
  medidas: MedidaCaseira[];
  /** Bebida pronta: a tela mostra ml em vez de g (1 ml = 1 g, REGRA DO APP). */
  liquido: boolean;
  /** Texto usado na busca: nome e palavras extras, sem acento. */
  busca: string;
}

const semAcento = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[´`'’]/g, '');

const medidas = (lista: Medida[] = []): MedidaCaseira[] =>
  lista.map(([t, gramas]) => ({ nome: TIPOS_MEDIDA[t][0], plural: TIPOS_MEDIDA[t][1], gramas }));

// ---------- bebidas ----------
// As tabelas dão as calorias por 100 g; para bebidas o app usa 1 ml = 1 g
// (REGRA DO APP: a densidade de sucos e refrigerantes fica perto da da água).
// Volumes de copo, lata, garrafa e jarra são os tamanhos vendidos no Brasil.

const ml = (nome: string, plural: string, gramas: number): MedidaCaseira => ({ nome, plural, gramas });
const COPOS = [ml('copo de 200 ml', 'copos de 200 ml', 200), ml('copo de 300 ml', 'copos de 300 ml', 300)];
const JARRA = ml('jarra de 1 litro', 'jarras de 1 litro', 1000);
const GARRAFINHA = ml('garrafa de 500 ml', 'garrafas de 500 ml', 500);
const LATA = ml('lata de 350 ml', 'latas de 350 ml', 350);
const LATINHA = ml('lata de 269 ml', 'latas de 269 ml', 269);
const GARRAFA_600 = ml('garrafa de 600 ml', 'garrafas de 600 ml', 600);
const GARRAFA_2L = ml('garrafa de 2 litros', 'garrafas de 2 litros', 2000);
const LATA_ENERGETICO = [ml('lata de 250 ml', 'latas de 250 ml', 250), ml('lata de 473 ml', 'latas de 473 ml', 473)];

/** Não são bebida pronta (pó, erva, preparo com farinha). */
const NAO_BEBIDA = /\b(po|em po|torrado|erva-mate|levedo|farinha|soluvel|nescafe|concentrado)\b/;

/** Medidas de bebida para o alimento, ou [] se não for bebida pronta. */
function medidasDeBebida(nome: string, cat: number): MedidaCaseira[] {
  const n = semAcento(nome);
  if (NAO_BEBIDA.test(n)) return [];
  if (cat === 8 && /energetic[ao]/.test(n)) return [...LATA_ENERGETICO, LATA, ...COPOS];
  if (cat === 8 && /refrigerante|coca-cola|guarana|fanta|sukita|tubaina|sprit|agua tonica|quinino|isotonica|gatorade|\bmate\b|q-refresko/.test(n))
    return [LATA, ...COPOS, GARRAFINHA, GARRAFA_600, GARRAFA_2L];
  if (cat === 8 && /^(cerveja|chopp)/.test(n)) return [LATINHA, LATA, GARRAFA_600, ...COPOS];
  if (/^suco|, suco$|^q-suco|^refresco|^limonada|caldo de cana|^cana, caldo|^agua de coco|^coco, agua/.test(n)) return [...COPOS, GARRAFINHA, JARRA];
  if (cat === 8 && /^(cha|cafe)/.test(n)) return [ml('xícara de 150 ml', 'xícaras de 150 ml', 150), ...COPOS];
  return [];
}

/** Medidas da tabela que confundem em bebida pronta (suco na taça, refrigerante na xícara). */
const ESTRANHAS_EM_BEBIDA = /^(taça|dose|xícara de chá|xícara de café|unidade|copo de requeijão|caneca)$/;

/**
 * Para bebida, primeiro copo, lata, garrafa e jarra; depois os copos da
 * tabela do IBGE. No máximo 8, sem repetir o nome.
 */
function comBebida(lista: MedidaCaseira[], nome: string, cat: number) {
  const bebida = medidasDeBebida(nome, cat);
  if (!bebida.length) return lista;
  const daTabela = lista.filter((m) => !ESTRANHAS_EM_BEBIDA.test(m.nome) && !bebida.some((b) => b.nome === m.nome));
  return [...bebida, ...daTabela].slice(0, 8);
}

const DA_TACO: Alimento[] = FOODS.map((f) => {
  const med = comBebida(medidas(MEDIDAS_TACO[f.tacoId]), f.nome, f.cat);
  return { ...f, fonte: 'taco', medidas: med, liquido: medidasDeBebida(f.nome, f.cat).length > 0, busca: semAcento(`${f.nome} ${med.map((m) => m.nome).join(' ')}`) };
});
const DO_IBGE: Alimento[] = IBGE.map(([id, nome, cat, kcal, proteinaG, carboG, gorduraG, fibraG, extra, med]) => ({
  tacoId: id,
  nome,
  cat,
  kcal,
  proteinaG,
  carboG,
  gorduraG,
  fibraG,
  cardapio: false,
  fonte: 'ibge',
  medidas: comBebida(medidas(med), nome, cat),
  liquido: medidasDeBebida(nome, cat).length > 0,
  busca: semAcento(`${nome} ${extra} ${comBebida(medidas(med), nome, cat).map((m) => m.nome).join(' ')}`),
}));

// ---------- do rótulo ----------
// Bebidas sem versão nas tabelas oficiais (rotulos-bebidas): valores por
// 100 ml do rótulo, lidos na Open Food Facts. Mudam com sabor e lote.

const ROTULO: [number, string, number, number, number, number, string][] = [
  // id, nome, kcal, proteína, carboidrato, gordura, palavras extras da busca
  [990000001, 'Refrigerante de guaraná zero açúcar (Antarctica)', 0, 0, 0, 0, 'zero diet light antarctica'],
  // Carboidrato pelas calorias (3 kcal ÷ 4 kcal/g), sem gordura nem proteína. REGRA DO APP.
  [990000002, 'Bebida energética sem açúcar (Monster Ultra)', 3, 0, 0.8, 0, 'zero diet light monster ultra energetico'],
];
const DO_ROTULO: Alimento[] = ROTULO.map(([id, nome, kcal, proteinaG, carboG, gorduraG, extra]) => {
  const med = medidasDeBebida(nome, 8);
  return {
    tacoId: id,
    nome,
    cat: 8,
    kcal,
    proteinaG,
    carboG,
    gorduraG,
    fibraG: 0,
    cardapio: false,
    fonte: 'rotulo',
    medidas: med,
    liquido: true,
    busca: semAcento(`${nome} ${extra} ${med.map((m) => m.nome).join(' ')}`),
  };
});

/** Id estável a partir do nome e da marca (o diário guarda o id). */
function idDeMarca(texto: string) {
  let h = 2166136261;
  for (let i = 0; i < texto.length; i++) {
    h ^= texto.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return 2_000_000_000 + (h % 1_000_000_000);
}

// Produtos de marca do Brasil com a tabela do rótulo (rotulos-off): La Creme,
// Milka, biscoitos, iogurtes... A tela avisa que o valor é do rótulo.
const DE_MARCA: Alimento[] = ROTULOS.map(([nome, marca, cat, kcal, proteinaG, carboG, gorduraG, fibraG, porcao, liquido]) => {
  // "Nome, Marca": a lista mostra o nome em cima e a marca embaixo (texto depois da vírgula).
  const base = nome.replace(/,/g, ' ');
  const completo = marca && !semAcento(nome).includes(semAcento(marca)) ? `${base}, ${marca}` : base;
  const daPorcao: MedidaCaseira[] = porcao > 0 ? [{ nome: 'porção do rótulo', plural: 'porções do rótulo', gramas: porcao }] : [];
  // Bebida: as medidas do tipo (lata de energético, jarra de suco...), ou as de refrigerante.
  const pronta = !!liquido && !NAO_BEBIDA.test(semAcento(nome)); // "Nescau em pó" não é bebida pronta
  const deBebida = pronta ? (medidasDeBebida(nome, 8).length ? medidasDeBebida(nome, 8) : medidasDeBebida('refrigerante', 8)) : [];
  const med = [...daPorcao, ...deBebida.filter((m) => m.gramas !== porcao)].slice(0, 8);
  return {
    tacoId: idDeMarca(`${nome}|${marca}`),
    nome: completo,
    cat,
    kcal,
    proteinaG,
    carboG,
    gorduraG,
    fibraG,
    cardapio: false,
    fonte: 'rotulo',
    medidas: med,
    liquido: pronta,
    busca: semAcento(`${completo} ${med.map((m) => m.nome).join(' ')}`),
  };
});

export const ALIMENTOS: Alimento[] = [...DA_TACO, ...DO_IBGE, ...DO_ROTULO, ...DE_MARCA];
const POR_ID = new Map(ALIMENTOS.map((a) => [a.tacoId, a]));

export function acharAlimento(id: number) {
  return POR_ID.get(id);
}

/**
 * Nomes populares e regionais que as tabelas escrevem de outro jeito (REGRA DO
 * APP: só muda o que a busca encontra, nunca os valores). Cada palavra da
 * busca também aceita as alternativas.
 */
const SINONIMOS: Record<string, string[]> = {
  dagua: ['de sal', 'frances'],
  cacetinho: ['de sal', 'frances'],
  carioquinha: ['de sal', 'frances'],
  careca: ['de sal', 'frances'],
  frances: ['de sal'],
  aipim: ['mandioca'],
  macaxeira: ['mandioca'],
  bergamota: ['tangerina'],
  mexerica: ['tangerina'],
  jerimum: ['abobora'],
  bolacha: ['biscoito'],
  biscoito: ['bolacha'],
  refri: ['refrigerante'],
  galinha: ['frango'],
  vina: ['salsicha'],
  xis: ['sanduiche', 'hamburguer'],
  lanche: ['sanduiche'],
  chimia: ['geleia'],
  bife: ['carne'],
  mussarela: ['mucarela', 'mozarela'],
  muzarela: ['mucarela', 'mozarela'],
  mucarela: ['mozarela'],
  mozarela: ['mucarela'],
  // bebidas
  coca: ['coca-cola', 'de cola', 'tipo cola'],
  cocacola: ['coca-cola', 'de cola', 'tipo cola'],
  pepsi: ['de cola', 'tipo cola'],
  zero: ['diet', 'light'],
  diet: ['light'],
  antartica: ['guarana'],
  kuat: ['guarana'],
  sprite: ['sprit', 'limao'],
  soda: ['limao', 'sprit'],
  monster: ['energetica'],
  redbull: ['energetica'],
  energetico: ['energetica'],
  isotonico: ['isotonica', 'gatorade'],
  powerade: ['isotonica', 'gatorade'],
  gatorade: ['isotonica'],
  tang: ['q-suco', 'q-refresko', 'refresco'],
  breja: ['cerveja'],
  latinha: ['lata'],
};

/** Palavras trocadas só pelos sinônimos ("coca" não deve achar "cocada"). */
const SO_SINONIMO = new Set(['coca', 'cocacola']);

/** Palavras que não ajudam a achar (o "de" de "suco de laranja", "com açúcar"). */
const IGNORAR = new Set(['de', 'da', 'do', 'com', 'e', 'acucar', 'tradicional', 'normal']);

const COMUM = new Set(COMUNS);

/**
 * Busca por palavras em qualquer ordem, sem acento nem apóstrofo
 * ("pao dagua" acha "Pão de sal"). Sem texto, mostra os mais comuns.
 */
export function buscarAlimentos(q: string, { max = 50, cat }: { max?: number; cat?: number } = {}) {
  const termos = semAcento(q)
    .replace(/sem acucar/g, 'zero')
    .split(/[\s,\-/]+/)
    .filter((t) => t && !IGNORAR.has(t));
  const daCategoria = (a: Alimento) => !cat || a.cat === cat;
  if (termos.length === 0) {
    const base = cat ? ALIMENTOS.filter(daCategoria) : DA_TACO.filter((a) => COMUM.has(a.tacoId));
    return base.slice(0, max);
  }
  const alternativas = termos.map((t) => [...(SO_SINONIMO.has(t) ? [] : [t]), ...(SINONIMOS[t] ?? [])]);
  // Palavra curta ("la", "de") só vale no começo de uma palavra, senão casa com tudo.
  const tem = (busca: string, t: string) => (t.length <= 2 ? ` ${busca.replace(/[,(\-]/g, ' ')}`.includes(` ${t}`) : busca.includes(t));
  const achados = ALIMENTOS.filter((a) => daCategoria(a) && alternativas.every((alts) => alts.some((t) => tem(a.busca, t))));
  const frase = termos.length > 1 ? termos.join(' ') : '';
  // Primeiro os do dia a dia e os que começam com a palavra buscada; depois os nomes mais curtos.
  // Produto de marca vem depois das tabelas oficiais, a não ser que a busca seja pela marca.
  const nota = (a: Alimento) =>
    (COMUM.has(a.tacoId) && a.fonte === 'taco' ? 0 : 2) + (alternativas[0].some((t) => a.busca.startsWith(t)) ? 0 : 1) + (a.fonte === 'rotulo' && a.tacoId >= 2_000_000_000 && !(frase && a.busca.includes(frase)) ? 2 : 0);
  // Com medida caseira (1 unidade, 1 fatia) antes de só gramas, no mesmo nível.
  const semMedida = (a: Alimento) => (a.medidas.length ? 0 : 1);
  return achados.sort((a, b) => nota(a) - nota(b) || semMedida(a) - semMedida(b) || a.nome.length - b.nome.length).slice(0, max);
}

const num = (n: number) => (Number.isInteger(n) ? String(n) : n.toLocaleString('pt-BR', { maximumFractionDigits: 2 }));

/** "1 unidade", "2 unidades", "½ fatia", "1,5 xícara de chá". */
export function textoPorcao(qtd: number, m: MedidaCaseira) {
  const n = qtd === 0.5 ? '½' : num(qtd);
  return `${n} ${qtd > 1 ? m.plural : m.nome}`;
}
