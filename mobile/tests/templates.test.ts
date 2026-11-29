import { describe, expect, it } from 'vitest';

import { findExercise } from '@/data/exercises';
import { findRegion, plannedWeeklySets, REGIONS } from '@/lib/body';
import { buildFromTemplate, emptyRoutines, TEMPLATES } from '@/lib/templates';

const cfg = { seriesPrep: 1, seriesValidas: 3, repsAlvo: 10, descansoPrepSeg: 60, descansoValidaSeg: 120 };

describe('montar meu treino', () => {
  it('todo exercício dos modelos existe na biblioteca', () => {
    for (const t of TEMPLATES) for (const tr of t.treinos) for (const id of tr.exercicios) expect(findExercise(id), `${t.id}: ${id}`).toBeDefined();
  });

  it('aplica as séries escolhidas pelo usuário em todos os exercícios', () => {
    const rs = buildFromTemplate(TEMPLATES[1], { ...cfg, seriesValidas: 4, repsAlvo: 8 });
    expect(rs.every((r) => r.exercicios.every((e) => e.seriesValidas === 4 && e.repsAlvo === 8 && e.seriesPrep === 1))).toBe(true);
  });

  it('ids não colidem com treinos existentes', () => {
    const rs = buildFromTemplate(TEMPLATES[0], cfg, { existentes: ['a', 'b'] });
    expect(rs.map((r) => r.id)).toEqual(['a-2', 'b-2']);
    expect(emptyRoutines(['Peito', 'Peito']).map((r) => r.id)).toEqual(['peito', 'peito-2']);
  });

  it('superior e inferior com 3 válidas, 4x: peito, costas e quadríceps na faixa de 10 a 20', () => {
    const rs = buildFromTemplate(TEMPLATES.find((t) => t.id === 'upper-lower')!, cfg);
    for (const id of ['peito', 'costas', 'quadriceps']) {
      const s = plannedWeeklySets(rs, 4, findRegion(id)!);
      expect(s, id).toBeGreaterThanOrEqual(10);
      expect(s, id).toBeLessThanOrEqual(20);
    }
  });

  it('o volume planejado muda com as séries do usuário', () => {
    const t = TEMPLATES.find((x) => x.id === 'ppl')!;
    const peito = findRegion('peito')!;
    const com2 = plannedWeeklySets(buildFromTemplate(t, { ...cfg, seriesValidas: 2 }), 3, peito);
    const com4 = plannedWeeklySets(buildFromTemplate(t, { ...cfg, seriesValidas: 4 }), 3, peito);
    expect(com4).toBe(com2 * 2);
    expect(REGIONS.length).toBeGreaterThan(10);
  });
});
