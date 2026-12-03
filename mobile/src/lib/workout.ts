import { seriesAlvo } from './stats';
import type { RoutineExercise, SerieAlvo, SetType } from './types';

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
  /** Carga e reps desta série no treino. */
  meta: SerieAlvo;
}

export function plan(exs: RoutineExercise[]): Planned[] {
  return exs.flatMap((ex, exIndex) => {
    const metas = seriesAlvo(ex);
    const total = metas.length;
    return metas.map(({ tipo, cargaKg, reps }, setIndex) => ({
      ex,
      exIndex,
      setIndex,
      total,
      tipo,
      descansoSeg: tipo === 'prep' ? ex.descansoPrepSeg : ex.descansoValidaSeg,
      meta: { cargaKg, reps },
    }));
  });
}

