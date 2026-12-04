import { IBGE } from '@/data/ibge';
import { COMUNS, FOODS, type Food } from '@/data/taco';

// Todos os alimentos do diário: a TACO (taco2011) mais a tabela do IBGE dos
// alimentos consumidos no Brasil (ibge2011-composicao), que traz pratos,
// pães, industrializados e preparos (frito, grelhado, ensopado...). Os valores
// vêm sempre dessas duas tabelas. O cardápio da IA continua só com a TACO
// (FOODS com cardapio), igual ao backend.
// Só no app: o backend não precisa da tabela do IBGE (o diário é calculado aqui).

export interface Alimento extends Food {
  fonte: 'taco' | 'ibge';
  /** Texto usado na busca: nome e palavras extras, sem acento. */
  busca: string;
}

const semAcento = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[´`'’]/g, '');

const DA_TACO: Alimento[] = FOODS.map((f) => ({ ...f, fonte: 'taco', busca: semAcento(f.nome) }));
const DO_IBGE: Alimento[] = IBGE.map(([id, nome, cat, kcal, proteinaG, carboG, gorduraG, fibraG, extra]) => ({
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
  busca: semAcento(`${nome} ${extra ?? ''}`),
}));

export const ALIMENTOS: Alimento[] = [...DA_TACO, ...DO_IBGE];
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
};

const COMUM = new Set(COMUNS);

/**
 * Busca por palavras em qualquer ordem, sem acento nem apóstrofo
 * ("pao dagua" acha "Pão de sal"). Sem texto, mostra os mais comuns.
 */
export function buscarAlimentos(q: string, { max = 50, cat }: { max?: number; cat?: number } = {}) {
  const termos = semAcento(q).split(/[\s,]+/).filter(Boolean);
  const daCategoria = (a: Alimento) => !cat || a.cat === cat;
  if (termos.length === 0) {
    const base = cat ? ALIMENTOS.filter(daCategoria) : DA_TACO.filter((a) => COMUM.has(a.tacoId));
    return base.slice(0, max);
  }
  const alternativas = termos.map((t) => [t, ...(SINONIMOS[t] ?? [])]);
  const achados = ALIMENTOS.filter((a) => daCategoria(a) && alternativas.every((alts) => alts.some((t) => a.busca.includes(t))));
  // Primeiro os do dia a dia e os que começam com a palavra buscada; depois os nomes mais curtos.
  const nota = (a: Alimento) => (COMUM.has(a.tacoId) && a.fonte === 'taco' ? 0 : 2) + (alternativas[0].some((t) => a.busca.startsWith(t)) ? 0 : 1);
  return achados.sort((a, b) => nota(a) - nota(b) || a.nome.length - b.nome.length).slice(0, max);
}
