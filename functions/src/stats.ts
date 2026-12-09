// Cópia de mobile/src/lib/stats.ts — mantenha as duas iguais.
import { ALL_GROUPS, findExercise } from './data/exercises';
import type { MuscleGroup, RoutineExercise, SerieAlvo, Session, SessionSet, SetType } from './types';

// Cálculos de progresso feitos no próprio app. O backend repete a mesma
// lógica (functions/src/stats.ts) para montar o contexto da IA.
// Cada constante cita o id da evidência (data/evidence.ts). O que é regra
// do próprio app, sem estudo por trás, está marcado como REGRA DO APP.

/**
 * Faixa recomendada de séries válidas por músculo por semana.
 * 10: schoenfeld2017-volume. 20: bazvalle2022-volume. Acima de 20 o ganho
 * extra tende a ser menor (pelland2026-volume).
 */
export const WEEKLY_SETS_REF = { min: 10, max: 20 };

/** Série em que o músculo é secundário conta como meia série (pelland2026-volume). */
export const INDIRECT_SET_WEIGHT = 0.5;

/** Acima disso a estimativa de 1RM perde precisão (mayhew2008-1rm). */
export const MAX_REPS_FOR_1RM = 10;

/**
 * REGRA DO APP: variação mínima do 1RM estimado médio para dizer que a carga
 * "subiu" ou "caiu". Não vem de estudo; existe para não reagir a ruído.
 */
export const TREND_THRESHOLD_PCT = 2;

/**
 * 1RM estimado pela fórmula de Epley. Só é calculado com até 10 repetições
 * (mayhew2008-1rm). Serve para comparar evolução, não como teste real.
 */
export function estimate1RM(cargaKg: number, reps: number) {
  if (!cargaKg || !reps || reps > MAX_REPS_FOR_1RM) return 0;
  return reps === 1 ? cargaKg : cargaKg * (1 + reps / 30);
}

/** Quanto uma série conta para o volume de um grupo: 1 se primário, 0,5 se secundário. */
export function setWeightFor(set: Pick<SessionSet, 'exerciseId' | 'grupo'>, grupo: MuscleGroup) {
  if (set.grupo === grupo) return 1;
  const ex = findExercise(set.exerciseId);
  return ex?.secundarios?.includes(grupo) ? INDIRECT_SET_WEIGHT : 0;
}

/**
 * REGRA DO APP: de quanto em quanto a carga sobe nos botões de + e −.
 * Halter, barra, anilha e kettlebell vão de 1 em 1 kg (12, 13, 14), porque
 * academias têm halteres de quilo em quilo e anilhas de 1 kg. Máquina e polia
 * vão de 2,5 kg, o menor salto comum das placas. Exercício próprio ou
 * desconhecido vai de 1 em 1 kg, que sempre dá para ajustar.
 */
export function passoCarga(exerciseId: string) {
  const eq = findExercise(exerciseId)?.equipamento;
  return eq === 'maquina' || eq === 'polia' ? 2.5 : 1;
}

/** Carga total da série: se foi anotada por lado, vale o dobro. */
export function cargaTotal(s: { cargaKg: number; porLado?: boolean }) {
  return s.porLado ? s.cargaKg * 2 : s.cargaKg;
}

/**
 * Meta de cada série do exercício, já no número certo de séries: primeiro os
 * aquecimentos, depois as válidas. Série sem meta própria repete a anterior
 * do mesmo tipo; sem nenhuma, vale cargaAlvoKg × repsAlvo.
 */
export function seriesAlvo(
  ex: Pick<RoutineExercise, 'seriesPrep' | 'seriesValidas' | 'cargaAlvoKg' | 'repsAlvo' | 'metasPrep' | 'metasValidas'>,
): { tipo: SetType; cargaKg: number; reps: number }[] {
  const base = { cargaKg: ex.cargaAlvoKg, reps: ex.repsAlvo };
  const completa = (tipo: SetType, n: number, metas: SerieAlvo[] = []) =>
    Array.from({ length: Math.max(0, n) }, (_, k) => {
      const m = metas[Math.min(k, metas.length - 1)] ?? base;
      return { tipo, cargaKg: m.cargaKg, reps: m.reps };
    });
  return [...completa('prep', ex.seriesPrep, ex.metasPrep), ...completa('valida', ex.seriesValidas, ex.metasValidas)];
}

export function setVolume(s: SessionSet) {
  return cargaTotal(s) * s.reps;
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
 * válidas por semana (secundárias valem 0,5) e tendência de carga.
 * Abaixo de 10 séries = fraco (schoenfeld2017-volume). Na faixa e com carga
 * subindo = forte. Carga caindo = fraco (REGRA DO APP, ver TREND_THRESHOLD_PCT).
 */
export function summarizeGroups(sessions: Session[], semanas = 4, now = Date.now()): GroupSummary[] {
  const desde = now - semanas * 7 * 86400000;
  const recentes = sessions.filter((s) => s.inicio >= desde).sort((a, b) => a.inicio - b.inicio);
  const meio = desde + (now - desde) / 2;

  return ALL_GROUPS.map((grupo) => {
    const validas = recentes.flatMap((s) => s.sets.filter((x) => x.tipo === 'valida'));
    const series = validas.reduce((acc, x) => acc + setWeightFor(x, grupo), 0);
    if (series === 0) {
      return { grupo, seriesPorSemana: 0, tendenciaCarga: 0, status: 'sem-dados' as const };
    }
    const seriesPorSemana = series / semanas;
    // Tendência só com séries em que o grupo é o principal e com até 10 reps.
    const principais = validas.filter((x) => x.grupo === grupo && x.reps <= MAX_REPS_FOR_1RM);
    const media = (xs: SessionSet[]) =>
      xs.length ? xs.reduce((a, x) => a + estimate1RM(cargaTotal(x), x.reps), 0) / xs.length : 0;
    const antes = media(principais.filter((x) => x.inicio < meio));
    const depois = media(principais.filter((x) => x.inicio >= meio));
    const tendenciaCarga = antes > 0 && depois > 0 ? ((depois - antes) / antes) * 100 : 0;

    let status: GroupStatus = 'ok';
    if (seriesPorSemana < WEEKLY_SETS_REF.min || tendenciaCarga < -TREND_THRESHOLD_PCT) status = 'fraco';
    else if (tendenciaCarga > TREND_THRESHOLD_PCT) status = 'forte';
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
      if (set.tipo !== 'valida' || set.reps > MAX_REPS_FOR_1RM) continue;
      const cur = best.get(set.exerciseId);
      if (!cur || estimate1RM(cargaTotal(set), set.reps) > estimate1RM(cargaTotal(cur), cur.reps)) {
        best.set(set.exerciseId, set);
      }
    }
    for (const [id, set] of best) {
      const e1rm = estimate1RM(cargaTotal(set), set.reps);
      const entry = map.get(id) ?? { exerciseId: id, nome: set.nome, pontos: [], melhorE1rm: 0 };
      entry.pontos.push({ data: s.inicio, e1rm, cargaKg: cargaTotal(set), reps: set.reps });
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

/**
 * Sugestão de progressão de carga (acsm2009-progressao): se as séries
 * válidas da última vez passaram 2+ repetições do alvo, sugerir aumentar.
 * O incremento é o menor salto do equipamento (passoCarga, REGRA DO APP):
 * 1 kg em halter e barra, 2,5 kg em máquina e polia. Com 1 kg o salto fica
 * dentro dos 2–10% do ACSM a partir de 10 kg; com 2,5 kg, a partir de 25 kg.
 */
export function suggestLoadIncrease(ex: RoutineExercise, sessions: Session[]) {
  const ultima = [...sessions]
    .sort((a, b) => b.inicio - a.inicio)
    .find((s) => s.sets.some((x) => x.exerciseId === ex.exerciseId && x.tipo === 'valida'));
  if (!ultima) return null;
  const validas = ultima.sets.filter((x) => x.exerciseId === ex.exerciseId && x.tipo === 'valida');
  // Cada série comparada com a meta dela (2ª válida com a meta da 2ª válida).
  const metas = seriesAlvo(ex).filter((m) => m.tipo === 'valida');
  const meta = (k: number) => metas[Math.min(k, metas.length - 1)]?.reps ?? ex.repsAlvo;
  if (validas.length === 0 || !validas.every((x, k) => x.reps >= meta(k) + 2)) return null;
  const carga = Math.max(...validas.map((x) => x.cargaKg));
  return { de: carga, para: +(carga + passoCarga(ex.exerciseId)).toFixed(2), fonte: 'acsm2009-progressao' };
}

// ---------- relatório do treino ----------

export type ComparacaoMeta = 'acima' | 'abaixo' | 'meta' | 'misto' | 'sem-meta';

/**
 * Série feita contra a meta dela. Acima: carga e reps iguais ou maiores, com
 * pelo menos uma maior. Abaixo: as duas iguais ou menores, com uma menor.
 * Misto: mais carga e menos reps (ou o contrário).
 */
export function compararComMeta(x: SessionSet): { status: ComparacaoMeta; difKg: number; difReps: number } {
  if (x.metaKg === undefined || x.metaReps === undefined) return { status: 'sem-meta', difKg: 0, difReps: 0 };
  const difKg = Math.round((cargaTotal(x) - cargaTotal({ cargaKg: x.metaKg, porLado: x.porLado })) * 100) / 100;
  const difReps = x.reps - x.metaReps;
  const status: ComparacaoMeta =
    difKg === 0 && difReps === 0 ? 'meta' : difKg >= 0 && difReps >= 0 ? 'acima' : difKg <= 0 && difReps <= 0 ? 'abaixo' : 'misto';
  return { status, difKg, difReps };
}

/** Força da série para comparar com a última vez (Epley sem o limite de reps; só para comparar). */
const forca = (x: SessionSet) => cargaTotal(x) * (1 + x.reps / 30);

export interface RelatorioExercicio {
  exerciseId: string;
  nome: string;
  /** Da primeira série ao fim da última (com os descansos entre elas). */
  segundos: number;
  series: (SessionSet & ReturnType<typeof compararComMeta>)[];
  /** Melhor série válida de hoje contra a da última vez que fez esse exercício. */
  vsAntes: 'melhorou' | 'igual' | 'caiu' | 'primeira';
  melhorHoje?: SessionSet;
  melhorAntes?: SessionSet;
}

/** Variação menor que isso conta como "igual". REGRA DO APP, para não reagir a arredondamento. */
const IGUAL_PCT = 1;

export function relatorioSessao(s: Session, anteriores: Session[]): RelatorioExercicio[] {
  const ordem: string[] = [];
  for (const x of s.sets) if (!ordem.includes(x.exerciseId)) ordem.push(x.exerciseId);
  return ordem.map((id) => {
    const sets = s.sets.filter((x) => x.exerciseId === id);
    const validas = sets.filter((x) => x.tipo === 'valida');
    const melhorHoje = validas.reduce<SessionSet | undefined>((a, x) => (!a || forca(x) > forca(a) ? x : a), undefined);
    const antes = [...anteriores]
      .filter((o) => o.inicio < s.inicio && o.id !== s.id)
      .sort((a, b) => b.inicio - a.inicio)
      .find((o) => o.sets.some((x) => x.exerciseId === id && x.tipo === 'valida'));
    const melhorAntes = antes?.sets
      .filter((x) => x.exerciseId === id && x.tipo === 'valida')
      .reduce<SessionSet | undefined>((a, x) => (!a || forca(x) > forca(a) ? x : a), undefined);
    let vsAntes: RelatorioExercicio['vsAntes'] = 'primeira';
    if (melhorHoje && melhorAntes) {
      const pct = ((forca(melhorHoje) - forca(melhorAntes)) / forca(melhorAntes)) * 100;
      vsAntes = pct > IGUAL_PCT ? 'melhorou' : pct < -IGUAL_PCT ? 'caiu' : 'igual';
    }
    return {
      exerciseId: id,
      nome: sets[0].nome,
      segundos: Math.max(0, (Math.max(...sets.map((x) => x.fim)) - Math.min(...sets.map((x) => x.inicio))) / 1000),
      series: sets.map((x) => ({ ...x, ...compararComMeta(x) })),
      vsAntes,
      melhorHoje,
      melhorAntes,
    };
  });
}

const kgT = (n: number) => String(Math.round(n * 10) / 10);

/** O relatório em texto, para o contexto do coach. */
export function relatorioTexto(s: Session, anteriores: Session[]) {
  const data = new Date(s.inicio - 3 * 3600000).toISOString().slice(0, 10);
  const linhas = [`${s.routineNome} em ${data}, ${Math.round((s.fim - s.inicio) / 60000)} min, ${s.origem === 'relogio' ? 'pelo relógio' : 'pelo celular'}.`];
  for (const r of relatorioSessao(s, anteriores)) {
    const series = r.series
      .map((x) => `${x.tipo === 'prep' ? 'aq' : 'v'} ${kgT(x.cargaKg)}${x.porLado ? '/lado' : ''}kg×${x.reps}${x.metaKg !== undefined ? ` (meta ${kgT(x.metaKg)}×${x.metaReps}, ${x.status})` : ''}`)
      .join('; ');
    const antes = r.melhorAntes ? `, última vez melhor série ${kgT(r.melhorAntes.cargaKg)}kg×${r.melhorAntes.reps}` : '';
    linhas.push(`- ${r.nome} (${Math.round(r.segundos / 60)} min, ${r.vsAntes}${antes}): ${series}`);
  }
  return linhas.join('\n');
}
