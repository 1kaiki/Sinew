import { EVIDENCE_IDS } from './data/evidence';
import { EXERCISES } from './data/exercises';
import type { CoachProposal, Profile, Routine, RoutineExercise } from './types';

// Proposta de mudança de treino que o coach devolve. Separado de coach.ts
// (sem Firebase) para dar pra testar: mobile/tests/backend.test.ts.
export type RawProposal = {
  routineId: string;
  adicionar: { exerciseId: string; seriesPrep: number; seriesValidas: number; repsAlvo: number; cargaAlvoKg?: number }[];
  removerExerciseIds: string[];
  motivo: string;
  fontes?: string[];
};

/**
 * Descanso dos exercícios que o coach adiciona: o padrão que o usuário
 * escolheu em Ajustes. Sem padrão salvo, os mesmos valores do editor do app
 * (mobile/src/app/treino/[id].tsx).
 */
/** Descanso padrão da série válida: acima de 60 s (singer2024-descanso). */
const DESCANSO_VALIDA_PADRAO = 120;
/** Descanso padrão do aquecimento. REGRA DO APP (o estudo trata de séries válidas). */
const DESCANSO_PREP_PADRAO = 60;

const inteiro = (v: unknown, min: number, max: number, padrao: number) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : padrao;
};

/** Confere ids e completa a proposta com nomes e os padrões do usuário. */
export function normalizeProposal(raw: RawProposal | undefined, routines: Routine[], profile?: Partial<Profile>): CoachProposal | undefined {
  if (!raw) return undefined;
  const routine = routines.find((r) => r.id === raw.routineId);
  if (!routine) return undefined;
  const ids = new Set(routine.exercicios.map((e) => e.exerciseId));
  const remover = (raw.removerExerciseIds ?? []).filter((id) => ids.has(id));
  // Exercício que já está no treino (e não sai) não entra de novo.
  const ficam = new Set([...ids].filter((id) => !remover.includes(id)));
  const adicionar: RoutineExercise[] = [];
  for (const a of raw.adicionar ?? []) {
    const ex = EXERCISES.find((e) => e.id === a.exerciseId);
    if (!ex || ficam.has(ex.id)) continue;
    ficam.add(ex.id);
    adicionar.push({
      exerciseId: ex.id,
      nome: ex.nome,
      grupo: ex.grupo,
      seriesPrep: inteiro(a.seriesPrep, 0, 4, profile?.seriesPrepPadrao ?? 1),
      seriesValidas: inteiro(a.seriesValidas, 1, 4, profile?.seriesValidasPadrao ?? 3),
      descansoPrepSeg: profile?.descansoPrepSeg ?? DESCANSO_PREP_PADRAO,
      descansoValidaSeg: profile?.descansoValidaSeg ?? DESCANSO_VALIDA_PADRAO,
      cargaAlvoKg: Math.max(0, Math.min(1000, Number(a.cargaAlvoKg) || 0)),
      repsAlvo: inteiro(a.repsAlvo, 1, 50, profile?.repsPadrao ?? 10),
    });
  }
  if (adicionar.length === 0 && remover.length === 0) return undefined;
  // Proposta sem fonte válida é descartada: o app não aplica mudança sem evidência.
  const fontes = (raw.fontes ?? []).filter((id) => EVIDENCE_IDS.has(id));
  if (fontes.length === 0) return undefined;
  return { routineId: routine.id, routineNome: routine.nome, adicionar, removerExerciseIds: remover, motivo: raw.motivo, fontes };
}
