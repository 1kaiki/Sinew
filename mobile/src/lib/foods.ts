import { findFood, FOODS, type Food } from '@/data/taco';
import { foodMacros, itensComidos } from './diet';
import type { CardapioItem, FoodLogItem, Macros } from './types';

// Contas de alimentos no celular, sempre com os valores da TACO (taco2011).

const g5 = (g: number) => Math.max(5, Math.min(600, Math.round(g / 5) * 5));

export function itemFrom(f: Food, gramas: number): CardapioItem {
  return { tacoId: f.tacoId, nome: f.nome, gramas, ...foodMacros(f, gramas) };
}

/**
 * Trocas equivalentes: alimentos da mesma categoria da TACO, com a quantidade
 * que dá as mesmas calorias. Ordena pelos que ficam mais perto na proteína.
 */
export function swapOptions(item: CardapioItem, max = 8) {
  const atual = findFood(item.tacoId);
  if (!atual) return [];
  return FOODS.filter((f) => f.cat === atual.cat && f.cardapio && f.tacoId !== atual.tacoId && f.kcal > 0)
    .map((f) => itemFrom(f, g5((item.kcal / f.kcal) * 100)))
    .sort((a, b) => Math.abs(a.proteinaG - item.proteinaG) - Math.abs(b.proteinaG - item.proteinaG))
    .slice(0, max);
}

export function sumMacros(xs: Macros[]): Macros {
  const r1 = (n: number) => Math.round(n * 10) / 10;
  return {
    kcal: Math.round(xs.reduce((a, x) => a + x.kcal, 0)),
    proteinaG: r1(xs.reduce((a, x) => a + x.proteinaG, 0)),
    carboG: r1(xs.reduce((a, x) => a + x.carboG, 0)),
    gorduraG: r1(xs.reduce((a, x) => a + x.gorduraG, 0)),
  };
}

/** "2026-11-28" no fuso do aparelho. */
export function diaId(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/**
 * Média de calorias dos dias com diário preenchido nos últimos 14 dias.
 * Dia com menos da metade da meta é ignorado: provavelmente o registro ficou
 * incompleto (REGRA DO APP).
 */
export function mediaConsumo(dias: { id: string; itens: FoodLogItem[]; concluidas?: number[] }[], metaKcal: number, hoje = new Date()) {
  const limite = diaId(new Date(hoje.getTime() - 14 * 86400000));
  const validos = dias
    .filter((d) => d.id >= limite && d.id < diaId(hoje))
    .map((d) => sumMacros(itensComidos(d)).kcal)
    .filter((k) => k >= metaKcal * 0.5);
  if (validos.length === 0) return { mediaKcal: 0, dias: 0 };
  return { mediaKcal: Math.round(validos.reduce((a, k) => a + k, 0) / validos.length), dias: validos.length };
}
