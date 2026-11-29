import { describe, expect, it } from 'vitest';

import { findFood, searchFoods } from '@/data/taco';
import { computeDiet, MAX_WEEKLY_ADJUST_KCAL, MIN_KCAL, weeklyAdjustment } from '@/lib/diet';
import { diaId, itemFrom, mediaConsumo, swapOptions } from '@/lib/foods';
import type { DietInput } from '@/lib/types';

const DIA = 86400000;
const NOW = new Date(2026, 10, 28, 12).getTime();
const base: DietInput = { sexo: 'masculino', idade: 18, alturaCm: 178, pesoKg: 76.5, pesoMetaKg: 72, objetivo: 'perder', atividade: 'ativo', refeicoesPorDia: 4, restricoes: '' };
const plano = computeDiet(base);
const pesagens = (porSemana: number, n = 9, dias = 21) =>
  Array.from({ length: n }, (_, i) => ({ data: NOW - dias * DIA + (i * dias * DIA) / (n - 1), pesoKg: 76.5 + (porSemana * (i * dias)) / (n - 1) / 7 }));

describe('proteína por refeição (schoenfeld2018-refeicao)', () => {
  it('divide a meta do dia pelas refeições', () => {
    expect(plano.proteinaPorRefeicaoG).toBe(Math.round(168 / 4));
    expect(plano.fontes).toContain('schoenfeld2018-refeicao');
  });
});

describe('ajuste semanal pelo peso real', () => {
  it('sem pesagens suficientes não ajusta', () => {
    expect(weeklyAdjustment(plano, pesagens(-0.5, 2), undefined, NOW).status).toBe('poucos-dados');
    expect(weeklyAdjustment(plano, pesagens(-0.5, 5, 7), undefined, NOW).status).toBe('poucos-dados');
  });

  it('no ritmo do alvo fica como está', () => {
    const alvo = -76.5 * 0.007;
    const r = weeklyAdjustment(plano, pesagens(alvo), undefined, NOW);
    expect(r.status).toBe('no-rumo');
  });

  it('perdendo devagar demais, baixa as calorias (limitado a 250)', () => {
    const r = weeklyAdjustment(plano, pesagens(-0.2), undefined, NOW);
    expect(r.status).toBe('ajustar');
    if (r.status === 'ajustar') {
      expect(r.ritmoKgSemana).toBeCloseTo(-0.2, 2);
      // (−0,2 − (−0,5355)) × 7700 / 7 ≈ 369 → limitado
      expect(r.ajusteKcal).toBe(-MAX_WEEKLY_ADJUST_KCAL);
    }
  });

  it('perdendo rápido demais, sobe as calorias', () => {
    const r = weeklyAdjustment(plano, pesagens(-0.8), undefined, NOW);
    expect(r.status === 'ajustar' && r.ajusteKcal > 0).toBe(true);
  });

  it('com diário, calcula o gasto real pelo balanço', () => {
    const r = weeklyAdjustment(plano, pesagens(-0.2), { mediaKcal: 2600, dias: 10 }, NOW);
    expect(r.status).toBe('ajustar');
    if (r.status === 'ajustar') expect(r.gastoRealKcal).toBe(Math.round(2600 + (0.2 * 7700) / 7));
  });

  it('nunca leva a meta abaixo do piso', () => {
    const baixa = { ...plano, caloriasMeta: MIN_KCAL.masculino + 30 };
    const r = weeklyAdjustment(baixa, pesagens(0.1), undefined, NOW);
    if (r.status === 'ajustar') expect(baixa.caloriasMeta + r.ajusteKcal).toBeGreaterThanOrEqual(MIN_KCAL.masculino);
  });

  it('ajuste aprovado entra na fórmula e é limitado a ±750', () => {
    expect(computeDiet({ ...base, ajusteKcal: -200 }).caloriasMeta).toBe(plano.caloriasMeta - 200);
    expect(computeDiet({ ...base, ajusteKcal: -5000 }).caloriasMeta).toBe(plano.caloriasMeta - 750);
  });
});

describe('TACO no celular', () => {
  it('busca por palavras em qualquer ordem e sem acento', () => {
    const r = searchFoods('frango grelhado');
    expect(r.length).toBeGreaterThan(0);
    expect(r.every((f) => /frango/i.test(f.nome) && /grelhad/i.test(f.nome))).toBe(true);
    expect(searchFoods('feijao carioca')[0].nome).toMatch(/Feijão, carioca/);
  });

  it('item calculado pela TACO', () => {
    const arroz = findFood(3)!;
    expect(itemFrom(arroz, 200)).toMatchObject({ gramas: 200, kcal: 256, proteinaG: 5 });
  });

  it('troca equivalente mantém as calorias e a categoria', () => {
    const frango = itemFrom(findFood(410)!, 150);
    const ops = swapOptions(frango);
    expect(ops.length).toBeGreaterThan(3);
    for (const o of ops) {
      expect(findFood(o.tacoId)!.cat).toBe(findFood(410)!.cat);
      expect(Math.abs(o.kcal - frango.kcal) / frango.kcal).toBeLessThan(0.15);
    }
  });

  it('média de consumo ignora dias incompletos e o dia de hoje', () => {
    const hoje = new Date(2026, 10, 28, 12);
    const d = (back: number, kcal: number) => ({ id: diaId(new Date(hoje.getTime() - back * DIA)), itens: [{ ...itemFrom(findFood(3)!, (kcal / 128) * 100), refeicao: 0 }] });
    const r = mediaConsumo([d(0, 3000), d(1, 2400), d(2, 2600), d(3, 500)], 2570, hoje);
    expect(r.dias).toBe(2);
    expect(r.mediaKcal).toBeCloseTo(2500, -1);
  });
});
