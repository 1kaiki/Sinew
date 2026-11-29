import { findExercise } from '@/data/exercises';
import { SEED_ROUTINES } from '@/data/seed';
import { slug } from './format';
import type { Exercise, Routine, RoutineExercise } from './types';

// Modelos de divisão para o "Montar meu treino". A escolha dos exercícios de
// cada modelo é REGRA DO APP (combinações comuns de academia). O que tem fonte
// é o que o app mostra antes de criar: séries válidas por semana de cada
// músculo na faixa de 10 a 20 (schoenfeld2017-volume, pelland2026-volume) e
// cada músculo treinado 2x por semana (schoenfeld2016-frequencia).
// Séries, repetições e descansos são do próprio usuário: o modelo só traz a
// lista de exercícios, e tudo pode ser editado depois.

export interface TemplateRoutine {
  nome: string;
  descricao: string;
  exercicios: string[];
}

/** Divisão criada pelo usuário: users/{uid}/divisions. */
export interface Division {
  id: string;
  nome: string;
  treinos: TemplateRoutine[];
  criadoEm: number;
}

export interface Template {
  id: string;
  nome: string;
  resumo: string;
  /** Dias por semana em que o modelo funciona melhor. */
  dias: number[];
  treinos: TemplateRoutine[];
}

export const TEMPLATES: Template[] = [
  {
    id: 'full-body',
    nome: 'Corpo inteiro',
    resumo: 'Todo treino trabalha o corpo todo. Bom para 2 ou 3 dias.',
    dias: [2, 3],
    treinos: [
      { nome: 'A', descricao: 'Corpo inteiro', exercicios: ['supino-reto-maquina', 'puxada-alta-aberta', 'agachamento-maquina', 'mesa-flexora', 'elevacao-lateral-halter', 'rosca-direta-polia', 'triceps-triangulo-polia'] },
      { nome: 'B', descricao: 'Corpo inteiro', exercicios: ['supino-inclinado-halter', 'remada-maquina', 'leg-press-45', 'stiff', 'crucifixo-inverso', 'rosca-martelo', 'triceps-frances', 'panturrilha-sentado'] },
    ],
  },
  {
    id: 'upper-lower',
    nome: 'Superior e inferior',
    resumo: 'Alterna parte de cima e pernas. Cada músculo 2x por semana com 4 dias.',
    dias: [4],
    treinos: [
      { nome: 'Upper A', descricao: 'Peito, costas, ombro e braços', exercicios: ['supino-reto-maquina', 'puxada-alta-aberta', 'crucifixo-maquina', 'desenvolvimento-maquina', 'remada-baixa-aberta', 'elevacao-lateral-halter', 'rosca-alternada-halter', 'triceps-triangulo-polia'] },
      { nome: 'Lower A', descricao: 'Pernas e abdômen', exercicios: ['agachamento-maquina', 'mesa-flexora', 'cadeira-extensora', 'elevacao-pelvica', 'panturrilha-leg-45', 'abdominal-maquina'] },
      { nome: 'Upper B', descricao: 'Peito, costas, ombro e braços', exercicios: ['supino-inclinado-maquina', 'remada-maquina', 'pulldown', 'crossover', 'elevacao-lateral-polia', 'crucifixo-inverso', 'rosca-scott', 'triceps-frances'] },
      { nome: 'Lower B', descricao: 'Pernas e abdômen', exercicios: ['leg-press-45', 'stiff', 'cadeira-flexora', 'cadeira-extensora', 'adutora', 'panturrilha-sentado', 'prancha'] },
    ],
  },
  {
    id: 'ppl',
    nome: 'Empurrar, puxar, pernas',
    resumo: 'Push, Pull e Legs. 3 dias = 1x por semana; 6 dias = 2x.',
    dias: [3, 6],
    treinos: [
      { nome: 'Push', descricao: 'Peito, ombro e tríceps', exercicios: ['supino-reto-maquina', 'supino-inclinado-halter', 'desenvolvimento-maquina', 'elevacao-lateral-halter', 'crossover', 'triceps-triangulo-polia', 'triceps-frances'] },
      { nome: 'Pull', descricao: 'Costas, ombro posterior e bíceps', exercicios: ['puxada-alta-aberta', 'remada-baixa-aberta', 'remada-curvada', 'crucifixo-inverso', 'face-pull', 'rosca-direta-polia', 'rosca-martelo'] },
      { nome: 'Legs', descricao: 'Pernas e panturrilha', exercicios: ['agachamento-maquina', 'leg-press-45', 'mesa-flexora', 'stiff', 'cadeira-extensora', 'elevacao-pelvica', 'panturrilha-sentado'] },
    ],
  },
  {
    id: 'abc',
    nome: 'ABC',
    resumo: 'Peito e tríceps, costas e bíceps, pernas e ombro.',
    dias: [3, 6],
    treinos: [
      { nome: 'A', descricao: 'Peito e tríceps', exercicios: ['supino-reto-maquina', 'supino-inclinado-halter', 'crucifixo-maquina', 'crossover', 'triceps-triangulo-polia', 'triceps-frances'] },
      { nome: 'B', descricao: 'Costas e bíceps', exercicios: ['puxada-alta-aberta', 'remada-baixa-aberta', 'remada-maquina', 'pulldown', 'rosca-direta-polia', 'rosca-martelo'] },
      { nome: 'C', descricao: 'Pernas e ombro', exercicios: ['agachamento-maquina', 'leg-press-45', 'mesa-flexora', 'cadeira-extensora', 'desenvolvimento-maquina', 'elevacao-lateral-halter', 'crucifixo-inverso', 'panturrilha-sentado'] },
    ],
  },
  {
    id: 'sinew-5',
    nome: 'Divisão em 5 dias',
    resumo: 'BTO, PC, Lower 1, Upper e Lower 2. Parte de cima 3x, pernas 2x.',
    dias: [5],
    treinos: SEED_ROUTINES.map((r) => ({ nome: r.nome, descricao: r.descricao ?? '', exercicios: r.exercicios.map((e) => e.exerciseId) })),
  },
];

export interface SeriesConfig {
  seriesPrep: number;
  seriesValidas: number;
  repsAlvo: number;
  descansoPrepSeg: number;
  descansoValidaSeg: number;
}

/** Monta os treinos do modelo com as séries que o usuário escolheu. */
export function buildFromTemplate(
  t: Template,
  cfg: SeriesConfig,
  opts: { existentes?: string[]; ordemInicial?: number; customizados?: Exercise[] } = {},
): Routine[] {
  const usados = new Set(opts.existentes ?? []);
  return t.treinos.map((tr, i) => {
    const base = slug(tr.nome) || `treino-${i + 1}`;
    let id = base;
    let n = 2;
    while (usados.has(id)) id = `${base}-${n++}`;
    usados.add(id);
    const exercicios: RoutineExercise[] = tr.exercicios
      .map((exId) => findExercise(exId) ?? opts.customizados?.find((c) => c.id === exId))
      .filter((e): e is Exercise => !!e)
      .map((e) => ({
        exerciseId: e.id,
        nome: e.nome,
        grupo: e.grupo,
        seriesPrep: cfg.seriesPrep,
        seriesValidas: cfg.seriesValidas,
        descansoPrepSeg: cfg.descansoPrepSeg,
        descansoValidaSeg: cfg.descansoValidaSeg,
        cargaAlvoKg: 0,
        repsAlvo: cfg.repsAlvo,
      }));
    return { id, nome: tr.nome, descricao: tr.descricao, ordem: (opts.ordemInicial ?? 0) + i, exercicios };
  });
}

/** Transforma uma divisão do usuário em modelo selecionável. */
export function divisionTemplate(d: Division): Template {
  return { id: `minha-${d.id}`, nome: d.nome, resumo: `${d.treinos.length} treinos criados por você.`, dias: [], treinos: d.treinos };
}

/** Treinos vazios para quem quer montar do zero. */
export function emptyRoutines(nomes: string[], existentes: string[] = [], ordemInicial = 0): Routine[] {
  return buildFromTemplate(
    { id: 'zero', nome: 'Do zero', resumo: '', dias: [], treinos: nomes.map((nome) => ({ nome, descricao: '', exercicios: [] })) },
    { seriesPrep: 0, seriesValidas: 1, repsAlvo: 10, descansoPrepSeg: 60, descansoValidaSeg: 120 },
    { existentes, ordemInicial },
  );
}
