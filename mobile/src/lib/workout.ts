import type { RoutineExercise, SetType } from './types';

// Plano de séries de um treino, na ordem: para cada exercício, primeiro as
// séries de aquecimento e depois as válidas. O relógio usa a mesma ordem
// (watch/utils/routines.js).

export interface Planned {
  ex: RoutineExercise;
  exIndex: number;
  setIndex: number;
  total: number;
  tipo: SetType;
  descansoSeg: number;
}

export function plan(exs: RoutineExercise[]): Planned[] {
  return exs.flatMap((ex, exIndex) => {
    const total = ex.seriesPrep + ex.seriesValidas;
    return Array.from({ length: total }, (_, setIndex) => {
      const tipo: SetType = setIndex < ex.seriesPrep ? 'prep' : 'valida';
      return { ex, exIndex, setIndex, total, tipo, descansoSeg: tipo === 'prep' ? ex.descansoPrepSeg : ex.descansoValidaSeg };
    });
  });
}

