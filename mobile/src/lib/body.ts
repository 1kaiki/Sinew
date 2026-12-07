import type { ExtendedBodyPart, Slug } from 'react-native-body-highlighter';

import { findExercise } from '@/data/exercises';
import {
  cargaTotal,
  estimate1RM,
  exerciseProgress,
  INDIRECT_SET_WEIGHT,
  MAX_REPS_FOR_1RM,
  TREND_THRESHOLD_PCT,
  WEEKLY_SETS_REF,
  type ExerciseProgress,
  type GroupStatus,
} from './stats';
import type { Exercise, MuscleGroup, Routine, RoutineExercise, Session, SessionSet } from './types';

// Mapa do corpo: junta os grupos musculares do app nas regiões que a
// biblioteca react-native-body-highlighter desenha (docs/design.md).
// Os números seguem as mesmas regras de stats.ts (mesmas fontes); este
// arquivo só existe no celular porque o mapa é coisa de interface.

export type RegionId =
  | 'peito'
  | 'costas'
  | 'ombro'
  | 'ombro-posterior'
  | 'biceps'
  | 'triceps'
  | 'antebraco'
  | 'abdomen'
  | 'quadriceps'
  | 'posterior-coxa'
  | 'gluteo'
  | 'adutores'
  | 'panturrilha';

export interface Region {
  id: RegionId;
  nome: string;
  /** Artigo, para as frases ("no ombro", "nas costas", "para a panturrilha"). */
  artigo: 'o' | 'a' | 'os' | 'as';
  grupos: MuscleGroup[];
  front: Slug[];
  back: Slug[];
}

// O ombro é uma área só no desenho: de frente representa anterior + lateral,
// de costas representa o posterior.
export const REGIONS: Region[] = [
  { id: 'peito', nome: 'Peito', artigo: 'o', grupos: ['peito'], front: ['chest'], back: [] },
  { id: 'costas', nome: 'Costas', artigo: 'as', grupos: ['costas'], front: [], back: ['upper-back', 'trapezius'] },
  { id: 'ombro', nome: 'Ombro', artigo: 'o', grupos: ['ombro-anterior', 'ombro-lateral'], front: ['deltoids'], back: [] },
  { id: 'ombro-posterior', nome: 'Ombro posterior', artigo: 'o', grupos: ['ombro-posterior'], front: [], back: ['deltoids'] },
  { id: 'biceps', nome: 'Bíceps', artigo: 'o', grupos: ['biceps'], front: ['biceps'], back: [] },
  { id: 'triceps', nome: 'Tríceps', artigo: 'o', grupos: ['triceps'], front: ['triceps'], back: ['triceps'] },
  { id: 'antebraco', nome: 'Antebraço', artigo: 'o', grupos: ['antebraco'], front: ['forearm'], back: ['forearm'] },
  { id: 'abdomen', nome: 'Abdômen', artigo: 'o', grupos: ['abdomen'], front: ['abs', 'obliques'], back: [] },
  { id: 'quadriceps', nome: 'Quadríceps', artigo: 'o', grupos: ['quadriceps'], front: ['quadriceps'], back: [] },
  { id: 'posterior-coxa', nome: 'Posterior de coxa', artigo: 'o', grupos: ['posterior-coxa'], front: [], back: ['hamstring'] },
  { id: 'gluteo', nome: 'Glúteo', artigo: 'o', grupos: ['gluteo'], front: [], back: ['gluteal'] },
  { id: 'adutores', nome: 'Adutores', artigo: 'os', grupos: ['adutores'], front: ['adductors'], back: ['adductors'] },
  { id: 'panturrilha', nome: 'Panturrilha', artigo: 'a', grupos: ['panturrilha'], front: ['calves'], back: ['calves'] },
];

/** "no ombro", "nas costas". */
export const noRegiao = (r: Region) => `${{ o: 'no', a: 'na', os: 'nos', as: 'nas' }[r.artigo]} ${r.nome.toLowerCase()}`;
/** "ele", "elas". */
export const pronome = (r: Region) => ({ o: 'ele', a: 'ela', os: 'eles', as: 'elas' })[r.artigo];

export const findRegion = (id: string) => REGIONS.find((r) => r.id === id);

export function regionForSlug(slug: Slug | undefined, side: 'front' | 'back') {
  if (!slug) return undefined;
  return REGIONS.find((r) => (side === 'front' ? r.front : r.back).includes(slug));
}

/** Região onde o exercício é o músculo principal. */
export function regionOfGroup(grupo: MuscleGroup) {
  return REGIONS.find((r) => r.grupos.includes(grupo));
}

/**
 * Quanto uma série conta para a região: 1 se o músculo principal está nela,
 * 0,5 se só um secundário está (pelland2026-volume), 0 se nenhum.
 */
export function regionWeight(set: Pick<SessionSet, 'exerciseId' | 'grupo'>, region: Region) {
  if (region.grupos.includes(set.grupo)) return 1;
  const sec = findExercise(set.exerciseId)?.secundarios ?? [];
  return sec.some((g) => region.grupos.includes(g)) ? INDIRECT_SET_WEIGHT : 0;
}

export interface RegionSummary {
  region: Region;
  /** Diretas valem 1 e de apoio valem 0,5 (pelland2026-volume): diretas + apoio / 2. */
  seriesPorSemana: number;
  /** Séries por semana em que o músculo é o principal. */
  diretas: number;
  /** Séries por semana em que o músculo só ajuda (cada uma conta meia). */
  apoio: number;
  tendenciaCarga: number;
  status: GroupStatus;
}

/** Mesmo critério de summarizeGroups (stats.ts), aplicado por região. */
export function summarizeRegions(sessions: Session[], semanas = 4, now = Date.now()): RegionSummary[] {
  const desde = now - semanas * 7 * 86400000;
  const recentes = sessions.filter((s) => s.inicio >= desde && s.inicio <= now);
  const validas = recentes.flatMap((s) => s.sets.filter((x) => x.tipo === 'valida'));
  const meio = desde + (now - desde) / 2;

  return REGIONS.map((region) => {
    const { diretas, apoio, series } = contarSeries(validas.map((x) => ({ set: x, n: 1 })), region);
    if (series === 0) return { region, seriesPorSemana: 0, diretas: 0, apoio: 0, tendenciaCarga: 0, status: 'sem-dados' as const };
    const seriesPorSemana = series / semanas;
    const principais = validas.filter((x) => region.grupos.includes(x.grupo) && x.reps <= MAX_REPS_FOR_1RM);
    const media = (xs: SessionSet[]) =>
      xs.length ? xs.reduce((a, x) => a + estimate1RM(cargaTotal(x), x.reps), 0) / xs.length : 0;
    const antes = media(principais.filter((x) => x.inicio < meio));
    const depois = media(principais.filter((x) => x.inicio >= meio));
    const tendenciaCarga = antes > 0 && depois > 0 ? ((depois - antes) / antes) * 100 : 0;
    let status: GroupStatus = 'ok';
    if (seriesPorSemana < WEEKLY_SETS_REF.min || tendenciaCarga < -TREND_THRESHOLD_PCT) status = 'fraco';
    else if (tendenciaCarga > TREND_THRESHOLD_PCT) status = 'forte';
    return { region, seriesPorSemana, diretas: diretas / semanas, apoio: apoio / semanas, tendenciaCarga, status };
  });
}

const umaCasa = (n: number) => (Math.round(n * 10) / 10).toString().replace('.', ',');

/**
 * De onde vem o número de séries: "8 diretas e 6 de apoio. Apoio conta
 * meia série". Vazio quando não há série de apoio (o número já é só de diretas).
 */
export function origemDasSeries(r: Pick<RegionSummary, 'diretas' | 'apoio'>) {
  if (r.apoio <= 0) return '';
  const d = r.diretas > 0 ? `${umaCasa(r.diretas)} ${r.diretas === 1 ? 'direta' : 'diretas'} e ` : '';
  return `${d}${umaCasa(r.apoio)} de apoio. Apoio conta meia série.`;
}

/** Soma séries diretas e de apoio de uma região (n = quantas séries cada item vale). */
function contarSeries(itens: { set: Pick<SessionSet, 'exerciseId' | 'grupo'>; n: number }[], region: Region) {
  let diretas = 0;
  let apoio = 0;
  for (const { set, n } of itens) {
    const w = regionWeight(set, region);
    if (w === 1) diretas += n;
    else if (w > 0) apoio += n;
  }
  return { diretas, apoio, series: diretas + apoio * INDIRECT_SET_WEIGHT };
}

export const STATUS_LABEL: Record<GroupStatus, string> = {
  'sem-dados': 'Sem treino',
  fraco: 'Abaixo do ideal',
  ok: 'No ideal',
  forte: 'Evoluindo',
};

export interface BodyPalette {
  base: string;
  none: string;
  abaixo: string;
  ideal: string;
  evoluindo: string;
  foco: string;
  apoio: string;
}

export function statusColor(status: GroupStatus, p: BodyPalette) {
  return { 'sem-dados': p.none, fraco: p.abaixo, ok: p.ideal, forte: p.evoluindo }[status];
}

function parts(colors: Map<Slug, string>): ExtendedBodyPart[] {
  return [...colors.entries()].map(([slug, fill]) => ({ slug, styles: { fill } }));
}

/** Pinta cada região pela situação dela (tela Corpo). */
export function statusParts(summaries: RegionSummary[], side: 'front' | 'back', p: BodyPalette) {
  const map = new Map<Slug, string>();
  for (const s of summaries) {
    for (const slug of side === 'front' ? s.region.front : s.region.back) {
      map.set(slug, statusColor(s.status, p));
    }
  }
  return parts(map);
}

/** Pinta o que um treino trabalha: principal em destaque, secundário mais claro. */
export function routineParts(exercicios: Pick<RoutineExercise, 'exerciseId' | 'grupo'>[], side: 'front' | 'back', p: BodyPalette) {
  const map = new Map<Slug, string>();
  for (const region of REGIONS) {
    const w = Math.max(0, ...exercicios.map((e) => regionWeight(e, region)));
    if (w === 0) continue;
    for (const slug of side === 'front' ? region.front : region.back) {
      if (map.get(slug) !== p.foco) map.set(slug, w === 1 ? p.foco : p.apoio);
    }
  }
  return parts(map);
}

/** Destaca uma região só (tela de foco, coach). */
export function regionParts(region: Region, side: 'front' | 'back', color: string) {
  return parts(new Map((side === 'front' ? region.front : region.back).map((s) => [s, color] as const)));
}

/** Músculos (regiões) trabalhados como principais num treino, para o resumo em texto. */
export function routineRegions(exercicios: Pick<RoutineExercise, 'grupo'>[]) {
  const ids = new Set(exercicios.map((e) => regionOfGroup(e.grupo)?.id).filter(Boolean));
  return REGIONS.filter((r) => ids.has(r.id));
}

/**
 * Séries válidas por semana que a região recebe se o usuário fizer os treinos
 * como estão montados. Cada treino da divisão é feito diasPorSemana/N vezes
 * por semana (N = número de treinos). Mesmos pesos de regionWeight.
 */
export function plannedWeeklySets(routines: Routine[], diasPorSemana: number, region: Region) {
  return plannedSplit(routines, diasPorSemana, region).series;
}

/** Igual a plannedWeeklySets, separando diretas e de apoio. */
export function plannedSplit(routines: Routine[], diasPorSemana: number, region: Region) {
  if (routines.length === 0) return { diretas: 0, apoio: 0, series: 0 };
  const vezes = diasPorSemana / routines.length;
  const r = contarSeries(routines.flatMap((t) => t.exercicios.map((e) => ({ set: e, n: e.seriesValidas }))), region);
  return { diretas: r.diretas * vezes, apoio: r.apoio * vezes, series: r.series * vezes };
}

/** Status só pelo volume (para o plano, onde ainda não há carga registrada). */
export function statusByVolume(seriesPorSemana: number): GroupStatus {
  if (seriesPorSemana === 0) return 'sem-dados';
  return seriesPorSemana < WEEKLY_SETS_REF.min ? 'fraco' : 'ok';
}

/** Treinos que trabalham a região, como principal ou como apoio. */
export function routinesWorking(routines: Routine[], region: Region) {
  return routines.filter((r) => r.exercicios.some((e) => regionWeight(e, region) > 0));
}

/** Progresso de carga dos exercícios em que a região é a principal. */
export function regionProgress(sessions: Session[], region: Region): ExerciseProgress[] {
  const ids = new Set(
    sessions.flatMap((s) => s.sets.filter((x) => region.grupos.includes(x.grupo)).map((x) => x.exerciseId)),
  );
  return exerciseProgress(sessions).filter((e) => ids.has(e.exerciseId));
}

/**
 * Semanas desde o último recorde de 1RM estimado em qualquer exercício da
 * região. null quando não há dados.
 */
export function weeksSinceRecord(sessions: Session[], region: Region, now = Date.now()) {
  let ultimo = 0;
  for (const e of regionProgress(sessions, region)) {
    let max = 0;
    for (const p of e.pontos) {
      if (p.e1rm > max) {
        max = p.e1rm;
        ultimo = Math.max(ultimo, p.data);
      }
    }
  }
  if (!ultimo) return null;
  return Math.floor((now - ultimo) / (7 * 86400000));
}

/** Janela (semanas) usada para medir o ritmo do próprio usuário. REGRA DO APP. */
export const PROJECTION_WINDOW_WEEKS = 8;
/** Quantas semanas à frente o app projeta. REGRA DO APP. */
export const PROJECTION_AHEAD_WEEKS = 4;

/**
 * REGRA DO APP: projeta o 1RM estimado pelo ritmo do próprio usuário
 * (regressão linear dos pontos das últimas 8 semanas), 4 semanas à frente.
 * Não vem de estudo e não é promessa: só continua a linha que o usuário já
 * desenhou. Exige 3+ pontos em 2+ semanas e ritmo positivo; senão, null.
 */
export function projectE1rm(pontos: { data: number; e1rm: number }[], now = Date.now()) {
  const desde = now - PROJECTION_WINDOW_WEEKS * 7 * 86400000;
  const xs = pontos.filter((p) => p.data >= desde && p.e1rm > 0);
  if (xs.length < 3) return null;
  const semana = 7 * 86400000;
  const t = xs.map((p) => (p.data - xs[0].data) / semana);
  if (t[t.length - 1] - t[0] < 2) return null;
  const mt = t.reduce((a, v) => a + v, 0) / t.length;
  const my = xs.reduce((a, p) => a + p.e1rm, 0) / xs.length;
  let num = 0;
  let den = 0;
  t.forEach((ti, i) => {
    num += (ti - mt) * (xs[i].e1rm - my);
    den += (ti - mt) ** 2;
  });
  const inclinacao = den ? num / den : 0;
  if (inclinacao <= 0) return null;
  const tAgora = (now - xs[0].data) / semana;
  const atual = my + inclinacao * (tAgora - mt);
  const futuro = atual + inclinacao * PROJECTION_AHEAD_WEEKS;
  return { atual, futuro, porSemana: inclinacao };
}

// ---------- treino planejado (o que está salvo, antes de treinar) ----------

/** Situação de cada região pelo treino salvo: séries válidas por semana do plano. */
export function plannedSummaries(routines: Routine[], diasPorSemana: number): RegionSummary[] {
  return REGIONS.map((region) => {
    const { diretas, apoio, series } = plannedSplit(routines, diasPorSemana, region);
    return { region, seriesPorSemana: series, diretas, apoio, tendenciaCarga: 0, status: statusByVolume(series) };
  });
}

/** Exercícios do treino salvo que trabalham a região (principal primeiro), com o treino de cada um. */
export function plannedExercises(routines: Routine[], region: Region) {
  const out: { ex: RoutineExercise; treino: Routine; principal: boolean }[] = [];
  for (const treino of routines) {
    for (const ex of treino.exercicios) {
      const w = regionWeight(ex, region);
      if (w > 0) out.push({ ex, treino, principal: w === 1 });
    }
  }
  return out.sort((a, b) => Number(b.principal) - Number(a.principal));
}

/** Carga planejada do exercício principal mais pesado da região (null se não há). */
export function plannedLoad(routines: Routine[], region: Region) {
  const principais = plannedExercises(routines, region).filter((x) => x.principal && x.ex.cargaAlvoKg > 0);
  if (!principais.length) return null;
  const top = principais.reduce((a, x) =>
    cargaTotal({ cargaKg: x.ex.cargaAlvoKg, porLado: x.ex.cargaPorLado }) > cargaTotal({ cargaKg: a.ex.cargaAlvoKg, porLado: a.ex.cargaPorLado }) ? x : a,
  );
  return { cargaKg: top.ex.cargaAlvoKg, porLado: !!top.ex.cargaPorLado, reps: top.ex.repsAlvo, nome: top.ex.nome };
}

// ---------- "Melhore seu treino" (sugestões pelo treino salvo, sem IA) ----------

export interface Sugestao {
  region: Region;
  seriesPorSemana: number;
  /** falta: 0 séries; abaixo: menos de 10; acima: mais de 20. */
  tipo: 'falta' | 'abaixo' | 'acima';
  /** Ids da base que sustentam o aviso. */
  fontes: string[];
  /** Exercícios da biblioteca para esse músculo que ainda não estão no treino. */
  exercicios: Exercise[];
  /** Treino onde colocar (REGRA DO APP, veja treinoParaAdicionar). */
  treino?: Routine;
}

/**
 * REGRA DO APP: onde adicionar um exercício para a região. Se algum treino já
 * trabalha a região, vai nele (mantém o músculo no mesmo dia); senão, no treino
 * com menos séries válidas.
 */
export function treinoParaAdicionar(routines: Routine[], region: Region): Routine | undefined {
  const ja = routines.find((r) => r.exercicios.some((e) => region.grupos.includes(e.grupo)));
  if (ja) return ja;
  const series = (r: Routine) => r.exercicios.reduce((a, e) => a + e.seriesValidas, 0);
  return [...routines].sort((a, b) => series(a) - series(b))[0];
}

/**
 * Músculos fora da faixa de 10 a 20 séries válidas por semana no treino salvo
 * (schoenfeld2017-volume, bazvalle2022-volume; acima de 20 o ganho extra tende
 * a ser menor, pelland2026-volume). Ordem: os sem nenhuma série, depois os mais
 * abaixo, depois os acima.
 */
/** Regiões que vêm por último nas sugestões (ver sugestoesDoTreino). */
const REGIOES_DE_APOIO: RegionId[] = ['antebraco', 'adutores'];

export function sugestoesDoTreino(routines: Routine[], diasPorSemana: number, biblioteca: Exercise[]): Sugestao[] {
  if (!routines.length) return [];
  const noTreino = new Set(routines.flatMap((r) => r.exercicios.map((e) => e.exerciseId)));
  const out: Sugestao[] = [];
  for (const p of plannedSummaries(routines, diasPorSemana)) {
    const s = p.seriesPorSemana;
    const tipo = s === 0 ? 'falta' : s < WEEKLY_SETS_REF.min ? 'abaixo' : s > WEEKLY_SETS_REF.max ? 'acima' : null;
    if (!tipo) continue;
    out.push({
      region: p.region,
      seriesPorSemana: s,
      tipo,
      fontes: tipo === 'acima' ? ['bazvalle2022-volume', 'pelland2026-volume'] : ['schoenfeld2017-volume', 'bazvalle2022-volume'],
      exercicios: tipo === 'acima' ? [] : biblioteca.filter((e) => p.region.grupos.includes(e.grupo) && !noTreino.has(e.id)).slice(0, 3),
      treino: tipo === 'acima' ? undefined : treinoParaAdicionar(routines, p.region),
    });
  }
  // Ordem de prioridade (REGRA DO APP): fora do treino, abaixo, acima; dentro
  // de cada tipo, antebraço e adutores por último (costumam ser trabalhados
  // de apoio em puxadas e agachamentos) e depois quem tem menos séries.
  const ordem = { falta: 0, abaixo: 1, acima: 2 };
  const menor = (x: Sugestao) => (REGIOES_DE_APOIO.includes(x.region.id) ? 1 : 0);
  return out.sort((a, b) => ordem[a.tipo] - ordem[b.tipo] || menor(a) - menor(b) || a.seriesPorSemana - b.seriesPorSemana);
}
