import { describe, expect, it } from 'vitest';

import {
  estimate1RM,
  exerciseProgress,
  isoWeek,
  nextRoutineId,
  setWeightFor,
  suggestLoadIncrease,
  summarizeGroups,
  weekStreak,
  WEEKLY_SETS_REF,
} from '@/lib/stats';
import type { MuscleGroup, Session, SessionSet } from '@/lib/types';

const DIA = 86400000;
const NOW = new Date(2026, 10, 28, 12).getTime();

function set(exerciseId: string, grupo: MuscleGroup, cargaKg: number, reps: number, t: number, tipo: 'valida' | 'prep' = 'valida'): SessionSet {
  return { exerciseId, nome: exerciseId, grupo, tipo, cargaKg, reps, inicio: t, fim: t + 40000, descansoSeg: 120 };
}
function sessao(id: string, t: number, sets: SessionSet[], routineId = 'pc'): Session {
  return { id, routineId, routineNome: routineId, inicio: t, fim: t + 3600000, origem: 'celular', sets };
}

describe('1RM e volume', () => {
  it('Epley só até 10 repetições', () => {
    expect(estimate1RM(100, 10)).toBeCloseTo(133.33, 1);
    expect(estimate1RM(100, 1)).toBe(100);
    expect(estimate1RM(100, 11)).toBe(0);
    expect(estimate1RM(0, 8)).toBe(0);
  });

  it('músculo secundário conta meia série', () => {
    const s = set('supino-reto-maquina', 'peito', 60, 8, NOW);
    expect(setWeightFor(s, 'peito')).toBe(1);
    expect(setWeightFor(s, 'triceps')).toBe(0.5);
    expect(setWeightFor(s, 'costas')).toBe(0);
  });

  it('séries de aquecimento não contam no volume', () => {
    const sessions = [0, 1, 2, 3].map((w) =>
      sessao(`s${w}`, NOW - w * 7 * DIA - DIA, [
        set('crucifixo-maquina', 'peito', 70, 8, NOW - w * 7 * DIA - DIA, 'prep'),
        set('crucifixo-maquina', 'peito', 70, 8, NOW - w * 7 * DIA - DIA),
      ]),
    );
    const peito = summarizeGroups(sessions, 4, NOW).find((g) => g.grupo === 'peito')!;
    expect(peito.seriesPorSemana).toBe(1);
    expect(peito.status).toBe('fraco');
  });

  it('dentro da faixa de 10 a 20 séries = ok; carga subindo = forte', () => {
    const sessions: Session[] = [];
    for (let w = 0; w < 4; w++) {
      const t = NOW - (3 - w) * 7 * DIA - DIA;
      const carga = 60 + w * 5; // sobe ~8% por semana
      sessions.push(sessao(`s${w}`, t, Array.from({ length: 12 }, (_, i) => set('crucifixo-maquina', 'peito', carga, 8, t + i * 1000))));
    }
    const peito = summarizeGroups(sessions, 4, NOW).find((g) => g.grupo === 'peito')!;
    expect(peito.seriesPorSemana).toBe(12);
    expect(peito.seriesPorSemana).toBeGreaterThanOrEqual(WEEKLY_SETS_REF.min);
    expect(peito.tendenciaCarga).toBeGreaterThan(2);
    expect(peito.status).toBe('forte');
  });

  it('grupo sem treino fica sem dados', () => {
    expect(summarizeGroups([], 4, NOW).every((g) => g.status === 'sem-dados')).toBe(true);
  });
});

describe('progresso e sequência', () => {
  it('semana ISO', () => {
    expect(isoWeek(new Date(2026, 10, 28).getTime())).toBe('2026-W48');
    expect(isoWeek(new Date(2027, 0, 1).getTime())).toBe('2026-W53');
  });

  it('semanas seguidas', () => {
    const s = [0, 1, 2].map((w) => sessao(`s${w}`, NOW - w * 7 * DIA, []));
    expect(weekStreak(s, NOW)).toBe(3);
    expect(weekStreak([sessao('x', NOW - 14 * DIA, [])], NOW)).toBe(0);
  });

  it('próximo treino segue a ordem e volta ao começo', () => {
    const ids = ['bto', 'pc', 'lower-1'];
    expect(nextRoutineId(ids, [])).toBe('bto');
    expect(nextRoutineId(ids, [sessao('a', NOW, [], 'pc')])).toBe('lower-1');
    expect(nextRoutineId(ids, [sessao('a', NOW, [], 'lower-1')])).toBe('bto');
    // treino apagado: volta ao primeiro em vez de quebrar
    expect(nextRoutineId(ids, [sessao('a', NOW, [], 'apagado')])).toBe('bto');
  });

  it('progresso guarda a melhor série de cada sessão', () => {
    const p = exerciseProgress([
      sessao('a', NOW - DIA, [set('crucifixo-maquina', 'peito', 70, 8, NOW - DIA), set('crucifixo-maquina', 'peito', 72.5, 8, NOW - DIA)]),
    ]);
    expect(p[0].pontos[0].cargaKg).toBe(72.5);
  });

  it('sugere subir carga quando passou 2+ reps do alvo (acsm2009)', () => {
    const ex = { exerciseId: 'crucifixo-maquina', nome: 'Crucifixo', grupo: 'peito' as const, seriesPrep: 1, seriesValidas: 2, descansoPrepSeg: 60, descansoValidaSeg: 120, cargaAlvoKg: 70, repsAlvo: 8 };
    const ok = [sessao('a', NOW, [set('crucifixo-maquina', 'peito', 70, 10, NOW), set('crucifixo-maquina', 'peito', 70, 10, NOW)])];
    expect(suggestLoadIncrease(ex, ok)).toEqual({ de: 70, para: 72.5, fonte: 'acsm2009-progressao' });
    const nao = [sessao('a', NOW, [set('crucifixo-maquina', 'peito', 70, 10, NOW), set('crucifixo-maquina', 'peito', 70, 9, NOW)])];
    expect(suggestLoadIncrease(ex, nao)).toBeNull();
  });
});

import { compararComMeta, relatorioSessao, relatorioTexto } from '@/lib/stats';

describe('relatório do treino', () => {
  const serie = (cargaKg: number, reps: number, metaKg: number, metaReps: number, t = 0) =>
    ({ exerciseId: 'supino-reto-barra', nome: 'Supino reto barra', grupo: 'peito', tipo: 'valida', cargaKg, reps, metaKg, metaReps, inicio: t, fim: t + 40000, descansoSeg: 120 }) as never;

  it('compara cada série com a meta', () => {
    expect(compararComMeta(serie(80, 11, 80, 8))).toMatchObject({ status: 'acima', difKg: 0, difReps: 3 });
    expect(compararComMeta(serie(77.5, 8, 80, 8))).toMatchObject({ status: 'abaixo', difKg: -2.5 });
    expect(compararComMeta(serie(80, 8, 80, 8)).status).toBe('meta');
    expect(compararComMeta(serie(82.5, 6, 80, 8)).status).toBe('misto');
    expect(compararComMeta({ ...(serie(80, 8, 0, 0) as object), metaKg: undefined, metaReps: undefined } as never).status).toBe('sem-meta');
  });

  it('tempo no exercício, comparação com a última vez e texto para o coach', () => {
    const DIA = 86400000;
    const antes = { id: 'a', routineId: 'pc', routineNome: 'PC', inicio: 1000, fim: 2000, origem: 'celular', sets: [serie(75, 8, 75, 8, 1000)] } as never;
    const hoje = { id: 'b', routineId: 'pc', routineNome: 'PC', inicio: DIA, fim: DIA + 3600000, origem: 'celular', sets: [serie(80, 11, 80, 8, DIA), serie(80, 10, 80, 8, DIA + 240000)] } as never;
    const [r] = relatorioSessao(hoje, [antes, hoje]);
    expect(r.vsAntes).toBe('melhorou');
    expect(r.segundos).toBe(280);
    expect(relatorioTexto(hoje, [antes, hoje])).toContain('v 80kg×11 (meta 80×8, acima)');
  });
});
