import { describe, expect, it } from 'vitest';

import { copiaDeTreino } from '@/lib/routines';
import type { Routine } from '@/lib/types';

const treino = (id: string, nome: string, ordem = 0): Routine => ({ id, nome, ordem, exercicios: [] }) as unknown as Routine;

describe('copiaDeTreino', () => {
  it('numera a cópia e manda para o fim', () => {
    const todos = [treino('upper-1', 'Upper 1'), treino('lower-1', 'Lower 1', 1)];
    const c = copiaDeTreino(todos[0], todos);
    expect(c.nome).toBe('Upper 1 (2)');
    expect(c.ordem).toBe(2);
    expect(todos.some((r) => r.id === c.id)).toBe(false);
  });

  it('pula números já usados e respeita 12 caracteres', () => {
    const todos = [treino('a', 'Peito e Ombro'), treino('b', 'Peito e (2)')];
    const c = copiaDeTreino(todos[0], todos);
    expect(c.nome.length).toBeLessThanOrEqual(12);
    expect(c.nome).toBe('Peito e (3)');
  });
});

import { aplicarPadrao, mesmoPadrao, padraoEmOutroTreino, ultimaVez } from '@/lib/routines';
import type { RoutineExercise, Session } from '@/lib/types';

const ex = (exerciseId: string, cargaAlvoKg: number, repsAlvo = 10): RoutineExercise =>
  ({ exerciseId, nome: exerciseId, grupo: 'peito', seriesPrep: 1, seriesValidas: 3, descansoPrepSeg: 60, descansoValidaSeg: 120, cargaAlvoKg, repsAlvo }) as RoutineExercise;

describe('mesmo exercício em outro treino', () => {
  const a = { ...treino('upper-1', 'Upper 1'), exercicios: [ex('supino-reto-barra', 60)] } as Routine;
  const b = { ...treino('upper-2', 'Upper 2', 1), exercicios: [ex('supino-reto-barra', 40, 8)] } as Routine;

  it('acha no outro treino e não no próprio', () => {
    expect(padraoEmOutroTreino([a, b], 'upper-2', 'supino-reto-barra')?.treino.id).toBe('upper-1');
    expect(padraoEmOutroTreino([a], 'upper-1', 'supino-reto-barra')).toBeUndefined();
  });

  it('copia séries, carga e reps mantendo o resto', () => {
    const novo = aplicarPadrao({ ...b.exercicios[0], nota: 'banco 4' }, a.exercicios[0]);
    expect(novo.cargaAlvoKg).toBe(60);
    expect(novo.repsAlvo).toBe(10);
    expect(novo.nota).toBe('banco 4');
    expect(mesmoPadrao(novo, a.exercicios[0])).toBe(true);
  });
});

describe('ultimaVez', () => {
  const set = (tipo: 'prep' | 'valida', cargaKg: number, reps: number) => ({ exerciseId: 'supino-reto-barra', nome: '', grupo: 'peito', tipo, cargaKg, reps, inicio: 0, fim: 0, descansoSeg: 0 });
  const sessoes = [
    { id: 's2', routineId: 'upper-2', sets: [set('valida', 62.5, 8), set('valida', 60, 8)] },
    { id: 's1', routineId: 'upper-1', sets: [set('prep', 30, 12), set('valida', 55, 10)] },
  ] as unknown as Session[];

  it('pega a sessão mais recente com o exercício, na mesma posição', () => {
    expect(ultimaVez(sessoes, 'supino-reto-barra', 'valida', 1)).toEqual({ cargaKg: 60, reps: 8 });
    expect(ultimaVez(sessoes, 'supino-reto-barra', 'valida', 5)).toEqual({ cargaKg: 60, reps: 8 });
    expect(ultimaVez(sessoes, 'supino-reto-barra', 'prep', 0)).toEqual({ cargaKg: 30, reps: 12 });
    expect(ultimaVez(sessoes, 'remada-curvada', 'valida', 0)).toBeUndefined();
  });
});

import { mudarMeta, mudarSeries, resumoMetas } from '@/lib/routines';
import { seriesAlvo, suggestLoadIncrease } from '@/lib/stats';
import { plan } from '@/lib/workout';

describe('carga e reps de cada série', () => {
  it('treino antigo: todas as séries com a carga única', () => {
    const m = seriesAlvo(ex('x', 20, 8));
    expect(m).toHaveLength(4);
    expect(m[0]).toEqual({ tipo: 'prep', cargaKg: 20, reps: 8 });
    expect(m.every((s) => s.cargaKg === 20)).toBe(true);
  });

  it('cada série guarda a sua e a referência vira a válida mais pesada', () => {
    let e = ex('x', 10, 8);
    e = mudarMeta(e, 0, { cargaKg: 4, reps: 12 });
    e = mudarMeta(e, 3, { cargaKg: 14, reps: 6 });
    expect(seriesAlvo(e).map((s) => s.cargaKg)).toEqual([4, 10, 10, 14]);
    expect(e.cargaAlvoKg).toBe(14);
    expect(e.repsAlvo).toBe(6);
    expect(resumoMetas(e)).toBe('10 a 14 kg × 6 a 8');
  });

  it('mudar a quantidade mantém as metas e a nova repete a última do tipo', () => {
    let e = mudarMeta(ex('x', 10, 8), 0, { cargaKg: 4 });
    e = mudarMeta(e, 3, { cargaKg: 14 });
    e = mudarSeries(e, 2, 4);
    expect(seriesAlvo(e).map((s) => `${s.tipo}:${s.cargaKg}`)).toEqual(['prep:4', 'prep:4', 'valida:10', 'valida:10', 'valida:14', 'valida:14']);
    e = mudarSeries(e, 1, 2);
    expect(seriesAlvo(e).map((s) => s.cargaKg)).toEqual([4, 10, 10]);
  });

  it('o plano do treino leva a meta de cada série', () => {
    const e = mudarMeta(ex('x', 10, 8), 0, { cargaKg: 4, reps: 12 });
    expect(plan([e]).map((p) => p.meta)).toEqual([
      { cargaKg: 4, reps: 12 },
      { cargaKg: 10, reps: 8 },
      { cargaKg: 10, reps: 8 },
      { cargaKg: 10, reps: 8 },
    ]);
  });

  it('padrões com metas diferentes não são iguais, e aplicar copia as metas', () => {
    const a = mudarMeta(ex('x', 10, 8), 2, { cargaKg: 12 });
    const b = ex('x', 12, 8);
    expect(mesmoPadrao(a, b)).toBe(false);
    expect(mesmoPadrao(aplicarPadrao(b, a), a)).toBe(true);
  });

  it('progressão compara cada válida com a meta dela', () => {
    const e = mudarMeta(mudarMeta(ex('x', 10, 12), 3, { reps: 6 }), 2, { reps: 8 });
    const s = (reps: number[]): Session[] => [
      { id: 's', routineId: 'r', routineNome: 'R', inicio: 1, fim: 2, origem: 'celular', sets: reps.map((r) => ({ exerciseId: 'x', nome: 'x', grupo: 'peito', tipo: 'valida', cargaKg: 10, reps: r, inicio: 1, fim: 2, descansoSeg: 0 })) },
    ] as Session[];
    expect(suggestLoadIncrease(e, s([14, 10, 8]))).not.toBeNull();
    expect(suggestLoadIncrease(e, s([14, 9, 8]))).toBeNull();
  });
});

import { adicionarSerie, removerSerie } from '@/lib/routines';
import { passoCarga } from '@/lib/stats';

describe('adicionar e tirar série no editor', () => {
  const base = mudarMeta(ex('supino-reto-halter', 20), 3, { cargaKg: 24, reps: 8 });

  it('adiciona válida igual à última e aquecimento antes das válidas', () => {
    const mais = adicionarSerie(base, 'valida');
    expect(mais.seriesValidas).toBe(4);
    expect(seriesAlvo(mais).at(-1)).toEqual({ tipo: 'valida', cargaKg: 24, reps: 8 });
    const aq = adicionarSerie(base, 'prep');
    expect(aq.seriesPrep).toBe(2);
    expect(seriesAlvo(aq).map((m) => m.tipo)).toEqual(['prep', 'prep', 'valida', 'valida', 'valida']);
  });

  it('tira a série escolhida e mantém as outras', () => {
    const menos = removerSerie(base, 1); // 1ª válida
    expect(menos.seriesValidas).toBe(2);
    expect(seriesAlvo(menos).map((m) => m.cargaKg)).toEqual([20, 20, 24]);
    expect(removerSerie(base, 0).seriesPrep).toBe(0);
  });

  it('nunca fica sem válida', () => {
    let e = base;
    for (let k = 0; k < 5; k++) e = removerSerie(e, seriesAlvo(e).length - 1);
    expect(e.seriesValidas).toBe(1);
  });

  it('halter e barra de 1 em 1 kg; máquina e polia de 2,5', () => {
    expect(passoCarga('supino-reto-halter')).toBe(1);
    expect(passoCarga('supino-reto-barra')).toBe(1);
    expect(passoCarga('cadeira-extensora')).toBe(2.5);
    expect(passoCarga('crossover')).toBe(2.5);
    expect(passoCarga('meu-exercicio-proprio')).toBe(1);
  });
});
