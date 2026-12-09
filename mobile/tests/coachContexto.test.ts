import { describe, expect, it } from 'vitest';

import { contexto, volumePlanejado } from '../../functions/src/coach';
import { diaId, resumoDieta } from '../../functions/src/dietContext';
import type { DietPlan, FoodLogDay, Profile, Routine } from '../../functions/src/types';

const agora = Date.UTC(2026, 11, 8, 15);
const ex = (exerciseId: string, grupo: string, seriesValidas: number, cargaAlvoKg = 40) =>
  ({ exerciseId, nome: exerciseId, grupo, seriesPrep: 1, seriesValidas, descansoPrepSeg: 60, descansoValidaSeg: 120, cargaAlvoKg, repsAlvo: 10, metasValidas: Array.from({ length: seriesValidas }, (_, k) => ({ cargaKg: cargaAlvoKg + k * 2, reps: 10 - k })) }) as never;
const rotinas = [{ id: 'pull', nome: 'Pull', ordem: 0, exercicios: [ex('remada-curvada', 'costas', 4), ex('rosca-direta-barra', 'biceps', 3, 20)] }] as unknown as Routine[];

describe('contexto do coach', () => {
  it('volume planejado conta a remada como meia série de bíceps', () => {
    const v = volumePlanejado(rotinas, 2);
    expect(v.find((g) => g.grupo === 'biceps')!.series).toBe(10); // (3 + 4 × 0,5) × 2
    expect(v.find((g) => g.grupo === 'costas')!.series).toBe(8);
  });

  it('mostra cada série, idade, medidas e a dieta', () => {
    const perfil = { sexo: 'masculino', nascimento: '2004-03-10', alturaCm: 178, pesoKg: 80, nivel: 'intermediario', objetivo: 'hipertrofia', diasPorSemana: 2 } as Profile;
    const txt = contexto(perfil, rotinas, [], 'DIETA X', [{ id: 'a', data: agora - 60 * 86400000, pesoKg: 79, cinturaCm: 82 }, { id: 'b', data: agora - 86400000, pesoKg: 80.5, cinturaCm: 81 }], agora);
    expect(txt).toContain('22 anos');
    expect(txt).toContain('v 40kg×10, v 42kg×9, v 44kg×8');
    expect(txt).toContain('Bíceps: 10.0');
    expect(txt).toContain('peso 79 → 80,5 kg');
    expect(txt).toContain('cintura 82 → 81 cm');
    expect(txt).toContain('DIETA X');
  });
});

describe('dieta do coach com refeições marcadas e extras', () => {
  const plano = { sexo: 'masculino', atividade: 'leve', caloriasMeta: 2500, proteinaG: 160, carboG: 300, gorduraG: 70, objetivo: 'ganhar', pesoKg: 80, pesoMetaKg: 84, refeicoesPorDia: 4, proteinaPorRefeicaoG: 40, semanasEstimadas: 16,
    refeicoesPadrao: [{ itens: [{ tacoId: 1, nome: 'Pão francês', gramas: 50, porcao: '1 unidade', kcal: 150, proteinaG: 4, carboG: 29, gorduraG: 1.5 }] }] } as unknown as DietPlan;
  const it2 = (refeicao: number, kcal: number, nome = 'x') => ({ tacoId: 1, nome, gramas: 100, kcal, proteinaG: 20, carboG: 0, gorduraG: 0, refeicao });

  it('conta só o marcado, mostra hoje, extras e padrões', () => {
    const dias: FoodLogDay[] = [
      { id: diaId(agora - 86400000), itens: [it2(0, 1500), it2(1, 900), it2(-1, 300, 'Chocolate')], concluidas: [0] }, // conta 1500 + 300
      { id: diaId(agora), itens: [it2(0, 600), it2(-1, 200, 'Coxinha')], concluidas: [0], agua: [500, 500] },
    ];
    const txt = resumoDieta(plano, dias, [], agora);
    expect(txt).toContain('média 1800 kcal/dia');
    expect(txt).toContain('Comi a mais (fora das refeições): em 1 de 14 dias, média 300 kcal');
    expect(txt).toContain('- Café da manhã: Pão francês 1 unidade (150 kcal, 4 g proteína)');
    expect(txt).toContain('Hoje até agora: 800 de 2500 kcal');
    expect(txt).toContain('Comi a mais: Coxinha (200 kcal)');
    expect(txt).toContain('Água: 1 L.');
  });
});
