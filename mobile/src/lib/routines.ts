import { formatCarga, slug } from './format';
import { passoCarga, seriesAlvo } from './stats';
import type { Exercise, Profile, Routine, RoutineExercise, SerieAlvo, Session, SetType } from './types';

/** O nome do treino aparece no relógio: cabe no máximo isso. */
export const NOME_TREINO_MAX = 12;

/**
 * Cópia de um treino com nome e id livres: "Upper 1" vira "Upper 1 (2)",
 * depois "(3)"... Se não couber, encurta o nome original. A cópia vai para o
 * fim da divisão.
 */
export function copiaDeTreino(original: Routine, todos: Routine[]): Routine {
  const nomes = new Set(todos.map((r) => r.nome.toLowerCase()));
  const ids = new Set(todos.map((r) => r.id));
  let n = 2;
  let nome = '';
  do {
    const sufixo = ` (${n})`;
    nome = `${original.nome.slice(0, NOME_TREINO_MAX - sufixo.length).trim()}${sufixo}`;
    n++;
  } while (nomes.has(nome.toLowerCase()));
  let id = slug(nome) || 'treino';
  let k = 2;
  const base = id;
  while (ids.has(id)) id = `${base}-${k++}`;
  return { ...original, id, nome, ordem: todos.length };
}

// ---------- mesmo exercício em mais de um treino ----------

/** O mesmo exercício já configurado em outro treino da divisão (o primeiro que achar). */
export function padraoEmOutroTreino(
  todos: Routine[],
  routineId: string,
  exerciseId: string,
): { treino: Routine; ex: RoutineExercise } | undefined {
  for (const treino of todos) {
    if (treino.id === routineId) continue;
    const ex = treino.exercicios.find((x) => x.exerciseId === exerciseId);
    if (ex) return { treino, ex };
  }
  return undefined;
}

const CAMPOS_PADRAO = ['seriesPrep', 'seriesValidas', 'descansoPrepSeg', 'descansoValidaSeg', 'cargaAlvoKg', 'repsAlvo'] as const;

/** Séries, descanso, carga e reps de cada série (e se a carga é por lado) iguais. */
export function mesmoPadrao(a: RoutineExercise, b: RoutineExercise) {
  return (
    CAMPOS_PADRAO.every((k) => a[k] === b[k]) &&
    !!a.cargaPorLado === !!b.cargaPorLado &&
    JSON.stringify(seriesAlvo(a)) === JSON.stringify(seriesAlvo(b))
  );
}

/** Copia séries, descanso, carga e reps de cada série de `modelo` (mantém nome, ordem e observação). */
export function aplicarPadrao(ex: RoutineExercise, modelo: RoutineExercise): RoutineExercise {
  const copia = { ...ex };
  for (const k of CAMPOS_PADRAO) copia[k] = modelo[k];
  if (modelo.cargaPorLado) copia.cargaPorLado = true;
  else delete copia.cargaPorLado;
  return comMetas(copia, seriesAlvo(modelo));
}

// ---------- carga e reps de cada série ----------

/**
 * Grava a meta de cada série (lista na ordem de seriesAlvo: aquecimentos e
 * depois válidas) e atualiza a referência do exercício: a válida mais pesada.
 */
export function comMetas(ex: RoutineExercise, metas: { tipo: SetType; cargaKg: number; reps: number }[]): RoutineExercise {
  const so = (tipo: SetType): SerieAlvo[] => metas.filter((m) => m.tipo === tipo).map(({ cargaKg, reps }) => ({ cargaKg, reps }));
  const metasPrep = so('prep');
  const metasValidas = so('valida');
  const ref = metasValidas.reduce<SerieAlvo | undefined>((a, m) => (!a || m.cargaKg > a.cargaKg ? m : a), undefined);
  return {
    ...ex,
    seriesPrep: metasPrep.length,
    seriesValidas: metasValidas.length,
    metasPrep,
    metasValidas,
    ...(ref ? { cargaAlvoKg: ref.cargaKg, repsAlvo: ref.reps } : {}),
  };
}

/** Muda a quantidade de séries mantendo as metas que já existem. Série nova repete a última do mesmo tipo. */
export function mudarSeries(ex: RoutineExercise, seriesPrep: number, seriesValidas: number): RoutineExercise {
  const atual = seriesAlvo(ex);
  const prep = atual.filter((m) => m.tipo === 'prep');
  const validas = atual.filter((m) => m.tipo === 'valida');
  const completa = (lista: typeof atual, n: number, tipo: SetType, base: SerieAlvo) =>
    Array.from({ length: n }, (_, k) => lista[k] ?? { ...(lista[lista.length - 1] ?? base), tipo });
  const base = { cargaKg: ex.cargaAlvoKg, reps: ex.repsAlvo };
  return comMetas(ex, [...completa(prep, seriesPrep, 'prep', base), ...completa(validas, seriesValidas, 'valida', base)]);
}

/** Máximo de séries de cada tipo num exercício (REGRA DO APP: limite da tela, não recomendação). */
export const MAX_SERIES = 10;

/**
 * Tira uma série (posição na ordem de seriesAlvo). As outras mantêm carga e
 * reps. Sempre sobra pelo menos 1 válida; aquecimento pode ficar em 0.
 */
export function removerSerie(ex: RoutineExercise, posicao: number): RoutineExercise {
  const metas = seriesAlvo(ex);
  const alvo = metas[posicao];
  if (!alvo) return ex;
  if (alvo.tipo === 'valida' && metas.filter((m) => m.tipo === 'valida').length <= 1) return ex;
  return comMetas(ex, metas.filter((_, k) => k !== posicao));
}

/**
 * Põe mais uma série do tipo no fim das do mesmo tipo, com a carga e as reps
 * da última desse tipo (aquecimento novo sem nenhum antes copia a 1ª válida).
 */
export function adicionarSerie(ex: RoutineExercise, tipo: SetType): RoutineExercise {
  const metas = seriesAlvo(ex);
  const mesmas = metas.filter((m) => m.tipo === tipo);
  if (mesmas.length >= MAX_SERIES) return ex;
  const validas = metas.filter((m) => m.tipo === 'valida');
  const base = mesmas[mesmas.length - 1] ?? validas[0] ?? { cargaKg: ex.cargaAlvoKg, reps: ex.repsAlvo };
  return comMetas(ex, [...metas, { tipo, cargaKg: base.cargaKg, reps: base.reps }]);
}

/** Muda a meta de uma série (posição na ordem de seriesAlvo). */
export function mudarMeta(ex: RoutineExercise, posicao: number, patch: Partial<SerieAlvo>): RoutineExercise {
  return comMetas(ex, seriesAlvo(ex).map((m, k) => (k === posicao ? { ...m, ...patch } : m)));
}

const faixa = (xs: number[], f: (n: number) => string) => {
  const min = Math.min(...xs);
  const max = Math.max(...xs);
  return min === max ? f(min) : `${f(min).replace(/ kg.*/, '')} a ${f(max)}`;
};

/** Resumo das válidas: "20 kg × 8" ou, se mudam, "20 a 25 kg × 6 a 10". */
export function resumoMetas(ex: RoutineExercise) {
  const validas = seriesAlvo(ex).filter((m) => m.tipo === 'valida');
  if (!validas.length) return '';
  const carga = faixa(validas.map((m) => m.cargaKg), (n) => formatCarga(n, ex.cargaPorLado));
  const reps = faixa(validas.map((m) => m.reps), String);
  return `${carga} × ${reps}`;
}

/**
 * Carga e reps da última vez que esse exercício foi feito, em qualquer treino,
 * na mesma posição (ex.: 2ª série válida). `sessoes` em ordem da mais recente.
 * Se naquela vez houve menos séries, usa a última do mesmo tipo.
 */
export function ultimaVez(sessoes: Session[], exerciseId: string, tipo: SetType, posicao: number): { cargaKg: number; reps: number } | undefined {
  for (const s of sessoes) {
    const doTipo = s.sets.filter((x) => x.exerciseId === exerciseId && x.tipo === tipo);
    if (!doTipo.length) continue;
    const x = doTipo[Math.min(posicao, doTipo.length - 1)];
    return { cargaKg: x.cargaKg, reps: x.reps };
  }
  return undefined;
}

// ---------- exercício novo num treino ----------

/** Descanso padrão da série válida: acima de 60 s (singer2024-descanso). */
export const DESCANSO_VALIDA_PADRAO = 120;
/** Descanso padrão do aquecimento. REGRA DO APP (o estudo trata de séries válidas). */
export const DESCANSO_PREP_PADRAO = 60;

/**
 * Exercício pronto para entrar num treino: com as séries e o descanso que o
 * usuário escolheu em Ajustes; se o mesmo exercício já está em outro treino,
 * começa igual a ele.
 */
export function exercicioNovo(ex: Exercise, profile: Profile | null | undefined, todos: Routine[], routineId: string): RoutineExercise {
  const base: RoutineExercise = {
    exerciseId: ex.id,
    nome: ex.nome,
    grupo: ex.grupo,
    seriesPrep: profile?.seriesPrepPadrao ?? 1,
    seriesValidas: profile?.seriesValidasPadrao ?? 3,
    descansoPrepSeg: profile?.descansoPrepSeg ?? DESCANSO_PREP_PADRAO,
    descansoValidaSeg: profile?.descansoValidaSeg ?? DESCANSO_VALIDA_PADRAO,
    cargaAlvoKg: 0,
    repsAlvo: profile?.repsPadrao ?? 10,
  };
  const outro = padraoEmOutroTreino(todos, routineId, ex.id);
  return outro ? aplicarPadrao(base, outro.ex) : base;
}

/**
 * Progressão sugerida no relatório (acsm2009-progressao): sobe a meta de
 * carga de todas as séries válidas pelo menor salto do equipamento
 * (passoCarga), mantendo as reps.
 */
export function subirCarga(ex: RoutineExercise): RoutineExercise {
  const passo = passoCarga(ex.exerciseId);
  return comMetas(ex, seriesAlvo(ex).map((m) => (m.tipo === 'valida' ? { ...m, cargaKg: +(m.cargaKg + passo).toFixed(2) } : m)));
}
