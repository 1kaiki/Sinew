import { describe, expect, it } from 'vitest';

import { SEED_ROUTINES } from '@/data/seed';
import {
  findRegion,
  noRegiao,
  origemDasSeries,
  plannedWeeklySets,
  projectE1rm,
  regionForSlug,
  regionWeight,
  routineParts,
  routinesWorking,
  statusByVolume,
  summarizeRegions,
  weeksSinceRecord,
} from '@/lib/body';
import type { Session, SessionSet } from '@/lib/types';
import { body } from '@/theme/tokens';

const DIA = 86400000;
const NOW = new Date(2026, 10, 28, 12).getTime();
const ombro = findRegion('ombro')!;

function set(exerciseId: string, grupo: SessionSet['grupo'], cargaKg: number, reps: number, t: number): SessionSet {
  return { exerciseId, nome: exerciseId, grupo, tipo: 'valida', cargaKg, reps, inicio: t, fim: t + 40000, descansoSeg: 120 };
}

describe('mapa do corpo', () => {
  it('toque no desenho vira a região certa', () => {
    expect(regionForSlug('deltoids', 'front')?.id).toBe('ombro');
    expect(regionForSlug('deltoids', 'back')?.id).toBe('ombro-posterior');
    expect(regionForSlug('upper-back', 'back')?.id).toBe('costas');
    expect(regionForSlug('head', 'front')).toBeUndefined();
  });

  it('uma série conta uma vez só na região, mesmo pegando duas cabeças', () => {
    // desenvolvimento: principal anterior, secundário lateral -> 1, não 1,5
    expect(regionWeight({ exerciseId: 'desenvolvimento-maquina', grupo: 'ombro-anterior' }, ombro)).toBe(1);
    // supino: ombro anterior é secundário -> 0,5
    expect(regionWeight({ exerciseId: 'supino-reto-maquina', grupo: 'peito' }, ombro)).toBe(0.5);
  });

  it('volume planejado pelos treinos do seed (ombro = 10 séries válidas por semana)', () => {
    // BTO: elevação 2 + desenvolvimento 2; PC: supino inclinado 2 x 0,5;
    // Upper: supino reto 2 x 0,5 + desenvolvimento 2 + elevação 2.
    expect(plannedWeeklySets(SEED_ROUTINES, 5, ombro)).toBe(10);
    expect(plannedWeeklySets(SEED_ROUTINES, 0, ombro)).toBe(0);
    expect(plannedWeeklySets([], 5, ombro)).toBe(0);
    expect(statusByVolume(9.5)).toBe('fraco');
    expect(statusByVolume(10)).toBe('ok');
  });

  it('resumo por região usa só as últimas N semanas', () => {
    const antiga: Session = { id: 'a', routineId: 'bto', routineNome: 'BTO', inicio: NOW - 60 * DIA, fim: NOW - 60 * DIA + 1, origem: 'celular', sets: [set('elevacao-lateral-halter', 'ombro-lateral', 9, 11, NOW - 60 * DIA)] };
    const r = summarizeRegions([antiga], 4, NOW).find((x) => x.region.id === 'ombro')!;
    expect(r.status).toBe('sem-dados');
  });

  it('treino pinta principal forte e secundário claro', () => {
    const parts = routineParts([{ exerciseId: 'supino-reto-maquina', grupo: 'peito' }], 'front', body.stage);
    const cor = (slug: string) => parts.find((p) => p.slug === slug)?.styles?.fill;
    expect(cor('chest')).toBe(body.stage.foco);
    expect(cor('triceps')).toBe(body.stage.apoio);
    expect(cor('quadriceps')).toBeUndefined();
  });

  it('frases com artigo certo', () => {
    expect(noRegiao(findRegion('costas')!)).toBe('nas costas');
    expect(noRegiao(findRegion('panturrilha')!)).toBe('na panturrilha');
    expect(noRegiao(ombro)).toBe('no ombro');
  });
});

describe('projeção pelo ritmo do usuário (regra do app)', () => {
  const pts = (vals: number[]) => vals.map((e1rm, i) => ({ data: NOW - (vals.length - 1 - i) * 7 * DIA, e1rm }));

  it('continua a linha quando a carga sobe', () => {
    const p = projectE1rm(pts([10, 11, 12, 13]), NOW)!;
    expect(p.porSemana).toBeCloseTo(1, 5);
    expect(p.futuro).toBeCloseTo(17, 5);
  });

  it('não projeta com poucos pontos, carga parada ou caindo', () => {
    expect(projectE1rm(pts([10, 11]), NOW)).toBeNull();
    expect(projectE1rm(pts([10, 10, 10, 10]), NOW)).toBeNull();
    expect(projectE1rm(pts([13, 12, 11, 10]), NOW)).toBeNull();
  });

  it('semanas desde o último recorde', () => {
    const s = (d: number, carga: number): Session => ({ id: `s${d}`, routineId: 'bto', routineNome: 'BTO', inicio: NOW - d * DIA, fim: NOW - d * DIA + 1, origem: 'celular', sets: [set('elevacao-lateral-halter', 'ombro-lateral', carga, 10, NOW - d * DIA)] });
    expect(weeksSinceRecord([s(30, 8), s(21, 10), s(7, 9)], ombro, NOW)).toBe(3);
    expect(weeksSinceRecord([], ombro, NOW)).toBeNull();
  });
});

import { plannedExercises, plannedLoad, plannedSummaries } from '@/lib/body';
import type { Routine as Rotina } from '@/lib/types';

describe('treino planejado no corpo', () => {
  const ex = (exerciseId: string, grupo: string, seriesValidas: number, cargaAlvoKg = 0, cargaPorLado?: boolean) =>
    ({ exerciseId, nome: exerciseId, grupo, seriesPrep: 1, seriesValidas, descansoPrepSeg: 60, descansoValidaSeg: 120, cargaAlvoKg, repsAlvo: 10, cargaPorLado }) as never;
  const rotinas = [
    { id: 'a', nome: 'Upper 1', ordem: 0, exercicios: [ex('supino-reto-barra', 'peito', 4, 60), ex('leg-press-45', 'quadriceps', 3, 40, true)] },
    { id: 'b', nome: 'Upper 2', ordem: 1, exercicios: [ex('supino-inclinado-halter', 'peito', 3, 24)] },
  ] as unknown as Rotina[];
  const peito = findRegion('peito')!;

  it('soma as séries do plano por semana', () => {
    // 2 treinos, 4 dias/semana: cada treino 2x. Peito: (4 + 3) x 2 = 14.
    const p = plannedSummaries(rotinas, 4).find((r) => r.region.id === 'peito')!;
    expect(p.seriesPorSemana).toBe(14);
    expect(p.status).toBe('ok');
  });

  it('tríceps recebe meia série do supino e a remada conta para o bíceps', () => {
    // Supino reto e inclinado têm tríceps de apoio: (4 + 3) x 2 = 14 de apoio = 7 séries.
    const t = plannedSummaries(rotinas, 4).find((r) => r.region.id === 'triceps')!;
    expect(t).toMatchObject({ diretas: 0, apoio: 14, seriesPorSemana: 7 });
    expect(origemDasSeries(t)).toContain('14 de apoio');
    expect(routinesWorking(rotinas, findRegion('triceps')!).map((r) => r.nome)).toEqual(['Upper 1', 'Upper 2']);

    const costas = [{ id: 'c', nome: 'Pull', ordem: 0, exercicios: [ex('remada-curvada', 'costas', 4), ex('rosca-direta-barra', 'biceps', 3)] }] as unknown as Rotina[];
    const b = plannedSummaries(costas, 2).find((r) => r.region.id === 'biceps')!;
    // 1 treino, 2x por semana: rosca 3 x 2 = 6 diretas; remada 4 x 2 = 8 de apoio (= 4).
    expect(b).toMatchObject({ diretas: 6, apoio: 8, seriesPorSemana: 10 });
    expect(origemDasSeries(b)).toBe('6 diretas e 8 de apoio. Apoio conta meia série.');
  });

  it('lista exercícios e acha a carga principal (por lado conta em dobro)', () => {
    expect(plannedExercises(rotinas, peito).map((x) => x.treino.nome)).toEqual(['Upper 1', 'Upper 2']);
    expect(plannedLoad(rotinas, peito)).toMatchObject({ cargaKg: 60, porLado: false });
    expect(plannedLoad(rotinas, findRegion('quadriceps')!)).toMatchObject({ cargaKg: 40, porLado: true });
  });
});

import { EXERCISES as BIBLIOTECA } from '@/data/exercises';
import { sugestoesDoTreino } from '@/lib/body';

describe('Melhore seu treino', () => {
  const ex = (exerciseId: string, grupo: string, seriesValidas: number) =>
    ({ exerciseId, nome: exerciseId, grupo, seriesPrep: 0, seriesValidas, descansoPrepSeg: 60, descansoValidaSeg: 120, cargaAlvoKg: 0, repsAlvo: 10 }) as never;
  const rotinas = [
    { id: 'a', nome: 'A', ordem: 0, exercicios: [ex('supino-reto-barra', 'peito', 22), ex('cadeira-extensora', 'quadriceps', 3)] },
    { id: 'b', nome: 'B', ordem: 1, exercicios: [ex('remada-curvada', 'costas', 6)] },
  ] as unknown as Rotina[];
  const s = sugestoesDoTreino(rotinas, 2, BIBLIOTECA);

  it('aponta músculo sem série, abaixo e acima da faixa, nessa ordem', () => {
    const tipos = s.map((x) => x.tipo);
    expect(tipos.indexOf('falta')).toBeLessThan(tipos.indexOf('abaixo'));
    expect(tipos.indexOf('abaixo')).toBeLessThan(tipos.indexOf('acima'));
    expect(s.find((x) => x.region.id === 'peito')?.tipo).toBe('acima');
    expect(s.find((x) => x.region.id === 'quadriceps')?.tipo).toBe('abaixo');
    expect(s.find((x) => x.region.id === 'posterior-coxa')?.tipo).toBe('falta');
  });

  it('sugere exercícios fora do treino e o treino certo, sempre com fonte', () => {
    const quad = s.find((x) => x.region.id === 'quadriceps')!;
    expect(quad.treino?.id).toBe('a');
    expect(quad.exercicios.length).toBeGreaterThan(0);
    expect(quad.exercicios.some((e) => e.id === 'cadeira-extensora')).toBe(false);
    expect(s.every((x) => x.fontes.length > 0)).toBe(true);
  });

  it('antebraço e adutores ficam depois dos outros músculos do mesmo tipo', () => {
    const faltas = s.filter((x) => x.tipo === 'falta').map((x) => x.region.id);
    const apoio = Math.min(faltas.indexOf('antebraco'), faltas.indexOf('adutores'));
    expect(faltas.indexOf('posterior-coxa')).toBeLessThan(apoio);
    expect(faltas.slice(-2).sort()).toEqual(['adutores', 'antebraco']);
  });
});
