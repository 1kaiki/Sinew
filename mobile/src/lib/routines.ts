import { slug } from './format';
import type { Exercise, Profile, Routine, RoutineExercise, Session, SetType } from './types';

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

/** Séries, descanso, carga (e se é por lado) e reps iguais. */
export function mesmoPadrao(a: RoutineExercise, b: RoutineExercise) {
  return CAMPOS_PADRAO.every((k) => a[k] === b[k]) && !!a.cargaPorLado === !!b.cargaPorLado;
}

/** Copia séries, descanso, carga e reps de `modelo` (mantém nome, ordem e observação). */
export function aplicarPadrao(ex: RoutineExercise, modelo: RoutineExercise): RoutineExercise {
  const copia = { ...ex };
  for (const k of CAMPOS_PADRAO) copia[k] = modelo[k];
  if (modelo.cargaPorLado) copia.cargaPorLado = true;
  else delete copia.cargaPorLado;
  return copia;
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
