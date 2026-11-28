// Cópia de mobile/src/lib/stats.ts — mantenha as duas iguais.
import { ALL_GROUPS } from './data/exercises';
import type { MuscleGroup, Session, SessionSet } from './types';

// Cálculos de progresso feitos no próprio app. O backend repete a mesma
// lógica (functions/src/stats.ts) para montar o contexto da IA.

/** Faixa de referência de séries válidas por semana por grupo. Ajustável. */
export const WEEKLY_SETS_REF = { min: 6, max: 16 };

/** 1RM estimado pela fórmula de Epley. Serve para comparar evolução, não como teste real. */
export function estimate1RM(cargaKg: number, reps: number) {
  if (!cargaKg || !reps) return 0;
  return reps === 1 ? cargaKg : cargaKg * (1 + reps / 30);
}

export function setVolume(s: SessionSet) {
  return s.cargaKg * s.reps;
}

export function sessionVolume(session: Session) {
  return session.sets.reduce((sum, s) => sum + setVolume(s), 0);
}

export function sessionMinutes(session: Session) {
  return Math.round((session.fim - session.inicio) / 60000);
}

/** Chave da semana ISO, ex.: 2026-W48. */
export function isoWeek(ts: number) {
  const d = new Date(ts);
  const date = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const day = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((date.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${date.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
}

export type GroupStatus = 'fraco' | 'ok' | 'forte' | 'sem-dados';

export interface GroupSummary {
  grupo: MuscleGroup;
  seriesPorSemana: number;
  tendenciaCarga: number; // variação % do 1RM estimado médio (primeira x última metade)
  status: GroupStatus;
}

/**
 * Resume as últimas `semanas` semanas por grupo muscular: média de séries
 * válidas por semana e tendência de carga. Abaixo da faixa ou com carga
 * caindo = fraco; dentro da faixa com carga subindo = forte.
 */
export function summarizeGroups(sessions: Session[], semanas = 4, now = Date.now()): GroupSummary[] {
  const desde = now - semanas * 7 * 86400000;
  const recentes = sessions.filter((s) => s.inicio >= desde).sort((a, b) => a.inicio - b.inicio);
  const meio = desde + (now - desde) / 2;

  return ALL_GROUPS.map((grupo) => {
    const sets = recentes.flatMap((s) => s.sets.filter((x) => x.grupo === grupo && x.tipo === 'valida'));
    if (sets.length === 0) {
      return { grupo, seriesPorSemana: 0, tendenciaCarga: 0, status: 'sem-dados' as const };
    }
    const seriesPorSemana = sets.length / semanas;
    const media = (xs: SessionSet[]) =>
      xs.length ? xs.reduce((a, x) => a + estimate1RM(x.cargaKg, x.reps), 0) / xs.length : 0;
    const antes = media(sets.filter((x) => x.inicio < meio));
    const depois = media(sets.filter((x) => x.inicio >= meio));
    const tendenciaCarga = antes > 0 && depois > 0 ? ((depois - antes) / antes) * 100 : 0;

    let status: GroupStatus = 'ok';
    if (seriesPorSemana < WEEKLY_SETS_REF.min || tendenciaCarga < -2) status = 'fraco';
    else if (seriesPorSemana >= WEEKLY_SETS_REF.min && tendenciaCarga > 2) status = 'forte';
    return { grupo, seriesPorSemana, tendenciaCarga, status };
  });
}

export interface ExerciseProgress {
  exerciseId: string;
  nome: string;
  pontos: { data: number; e1rm: number; cargaKg: number; reps: number }[];
  melhorE1rm: number;
}

/** Melhor série válida de cada sessão, por exercício, em ordem de data. */
export function exerciseProgress(sessions: Session[]): ExerciseProgress[] {
  const map = new Map<string, ExerciseProgress>();
  for (const s of [...sessions].sort((a, b) => a.inicio - b.inicio)) {
    const best = new Map<string, SessionSet>();
    for (const set of s.sets) {
      if (set.tipo !== 'valida') continue;
      const cur = best.get(set.exerciseId);
      if (!cur || estimate1RM(set.cargaKg, set.reps) > estimate1RM(cur.cargaKg, cur.reps)) {
        best.set(set.exerciseId, set);
      }
    }
    for (const [id, set] of best) {
      const e1rm = estimate1RM(set.cargaKg, set.reps);
      const entry = map.get(id) ?? { exerciseId: id, nome: set.nome, pontos: [], melhorE1rm: 0 };
      entry.pontos.push({ data: s.inicio, e1rm, cargaKg: set.cargaKg, reps: set.reps });
      entry.melhorE1rm = Math.max(entry.melhorE1rm, e1rm);
      map.set(id, entry);
    }
  }
  return [...map.values()].sort((a, b) => b.pontos.length - a.pontos.length);
}

/** Semanas seguidas (até a atual) com pelo menos um treino. */
export function weekStreak(sessions: Session[], now = Date.now()) {
  const semanas = new Set(sessions.map((s) => isoWeek(s.inicio)));
  let streak = 0;
  let t = now;
  while (semanas.has(isoWeek(t))) {
    streak++;
    t -= 7 * 86400000;
  }
  return streak;
}

/** Sugere o próximo treino da sequência com base no último feito. */
export function nextRoutineId(routineIds: string[], sessions: Session[]) {
  if (routineIds.length === 0) return undefined;
  const last = [...sessions].sort((a, b) => b.inicio - a.inicio)[0];
  if (!last) return routineIds[0];
  const i = routineIds.indexOf(last.routineId);
  return routineIds[(i + 1) % routineIds.length];
}
