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
