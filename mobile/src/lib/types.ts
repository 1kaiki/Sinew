// Tipos compartilhados do app. O backend (functions/src/types.ts) e o relógio
// (watch/utils/routines.js) usam o mesmo formato, então mudanças aqui precisam
// ser replicadas lá.

export type MuscleGroup =
  | 'peito'
  | 'costas'
  | 'ombro-anterior'
  | 'ombro-lateral'
  | 'ombro-posterior'
  | 'biceps'
  | 'triceps'
  | 'antebraco'
  | 'quadriceps'
  | 'posterior-coxa'
  | 'gluteo'
  | 'adutores'
  | 'panturrilha'
  | 'abdomen';

export type Sex = 'masculino' | 'feminino';
export type Level = 'iniciante' | 'intermediario' | 'avancado';
export type Goal = 'hipertrofia' | 'forca' | 'emagrecimento' | 'condicionamento';
export type SetType = 'prep' | 'valida';

export type Equipamento = 'maquina' | 'barra' | 'halter' | 'polia' | 'smith' | 'peso-corporal' | 'anilha' | 'kettlebell' | 'elastico';

export interface Exercise {
  id: string;
  nome: string;
  grupo: MuscleGroup;
  secundarios?: MuscleGroup[];
  equipamento: Equipamento;
}

/** Meta de uma série: carga e repetições. */
export interface SerieAlvo {
  cargaKg: number;
  reps: number;
}

/** Um exercício dentro de um treino, com as metas de séries e descanso. */
export interface RoutineExercise {
  exerciseId: string;
  nome: string;
  grupo: MuscleGroup;
  seriesPrep: number;
  seriesValidas: number;
  descansoPrepSeg: number;
  descansoValidaSeg: number;
  /**
   * Referência do exercício: a série válida mais pesada. Vale para todas as
   * séries quando não há metas por série (treinos antigos, coach, Montar).
   */
  cargaAlvoKg: number;
  repsAlvo: number;
  /** Carga e reps de cada série de aquecimento, na ordem (seriesAlvo em stats.ts completa o que faltar). */
  metasPrep?: SerieAlvo[];
  /** Carga e reps de cada série válida, na ordem. */
  metasValidas?: SerieAlvo[];
  /** Carga anotada é de cada lado (leg press, halter em cada mão). Nas contas entra em dobro. */
  cargaPorLado?: boolean;
  nota?: string;
}

export interface Routine {
  id: string;
  nome: string;
  descricao?: string;
  ordem: number;
  exercicios: RoutineExercise[];
  atualizadoEm?: number;
}

export interface SessionSet {
  exerciseId: string;
  nome: string;
  grupo: MuscleGroup;
  tipo: SetType;
  cargaKg: number;
  /** cargaKg é de cada lado: nas contas (volume, 1RM) vale o dobro. */
  porLado?: boolean;
  reps: number;
  inicio: number;
  fim: number;
  descansoSeg: number;
  /** Meta desta série no treino (editor), para o relatório. Treinos antigos não têm. */
  metaKg?: number;
  metaReps?: number;
}

export interface Session {
  id: string;
  routineId: string;
  routineNome: string;
  inicio: number;
  fim: number;
  origem: 'relogio' | 'celular';
  fcMedia?: number;
  sets: SessionSet[];
}

export interface Profile {
  nome: string;
  sexo: Sex;
  nascimento: string; // AAAA-MM-DD
  alturaCm: number;
  pesoKg: number;
  nivel: Level;
  objetivo: Goal;
  diasPorSemana: number;
  /** Séries e repetições padrão dos exercícios novos (Ajustes e Montar treino). */
  seriesPrepPadrao?: number;
  seriesValidasPadrao?: number;
  repsPadrao?: number;
  /** Descanso padrão dos exercícios novos (Ajustes). */
  descansoPrepSeg?: number;
  descansoValidaSeg?: number;
  /** Foto de perfil: JPEG 256x256 em data URL (uns 30 KB), direto no documento. */
  foto?: string;
  /** Quando a pessoa autorizou mandar os dados para a IA (coach e cardápio). Sem isso o backend recusa. */
  iaAutorizadaEm?: number;
  onboardingCompleto: boolean;
  criadoEm: number;
}

export interface WeeklyStats {
  semana: string; // AAAA-Www
  seriesValidas: Partial<Record<MuscleGroup, number>>;
  volumeKg: Partial<Record<MuscleGroup, number>>;
  sessoes: number;
  minutos: number;
}

export interface BodyMetric {
  id: string;
  data: number;
  pesoKg: number;
  cinturaCm?: number;
  bracoCm?: number;
}

export type DietGoal = 'perder' | 'manter' | 'ganhar';
/** Níveis de atividade da FAO/WHO/UNU (2004), sem contar o treino de força registrado no app. */
export type ActivityLevel = 'leve' | 'ativo' | 'muito-ativo';

export interface DietInput {
  sexo: Sex;
  idade: number;
  alturaCm: number;
  pesoKg: number;
  pesoMetaKg: number;
  objetivo: DietGoal;
  atividade: ActivityLevel;
  refeicoesPorDia: number;
  restricoes: string;
  /**
   * Soma dos ajustes semanais aprovados pelo usuário (kcal), aplicada em cima
   * da fórmula. Vem da evolução real do peso (weeklyAdjustment em diet.ts).
   */
  ajusteKcal?: number;
}

export interface DietPlan extends DietInput {
  basalKcal: number;
  gastoTotalKcal: number;
  caloriasMeta: number;
  proteinaG: number;
  gorduraG: number;
  carboG: number;
  semanasEstimadas: number | null;
  /** Proteína de cada refeição: a meta do dia dividida pelas refeições. */
  proteinaPorRefeicaoG: number;
  /** Ids da base de evidências (data/evidence.ts) usados em cada número. */
  fontes: string[];
  cardapio?: Cardapio;
  /**
   * Refeição padrão de cada dia (índice = refeição): aparece todo dia e conta
   * quando marcada como comida. Cada uma é { itens } porque o Firestore não
   * aceita lista dentro de lista. Leia com padroesDoPlano (diet.ts).
   */
  refeicoesPadrao?: RefeicaoPadrao[];
  /** Meta de água escolhida pela pessoa (ml). Sem ela, vale a conta de waterGoal em diet.ts. */
  aguaMetaMl?: number;
  /** Histórico dos ajustes semanais aprovados. */
  ajustes?: { data: number; kcal: number; ritmoKgSemana: number }[];
  atualizadoEm: number;
}

/** Um alimento registrado no diário. Valores calculados pela TACO ou pela tabela do IBGE. */
export interface FoodLogItem extends Macros {
  tacoId: number;
  nome: string;
  gramas: number;
  /** Como a pessoa anotou, quando foi por medida caseira (ex.: "2 unidades"). */
  porcao?: string;
  /** Índice da refeição no dia (0 = primeira). -1 = "comi a mais" (fora das refeições). */
  refeicao: number;
}

/** Diário de um dia: users/{uid}/foodLog/{AAAA-MM-DD}. */
export interface FoodLogDay {
  id: string;
  itens: FoodLogItem[];
  /** Água bebida no dia, um número por registro (ml), na ordem em que foi anotada. */
  agua?: number[];
  /**
   * Refeições marcadas como comidas (índices). Só os itens delas e os extras
   * (refeicao -1) contam no dia. Dia sem o campo (anotado antes) conta tudo.
   */
  concluidas?: number[];
}

export interface Macros {
  kcal: number;
  proteinaG: number;
  carboG: number;
  gorduraG: number;
}

/** Item do cardápio. Os valores vêm da TACO, calculados pelo backend. */
/** Item de uma refeição padrão: igual ao do diário, sem a refeição. */
export type ItemPadrao = Omit<FoodLogItem, 'refeicao'>;

/** Uma refeição padrão (os alimentos dela). */
export interface RefeicaoPadrao {
  itens: ItemPadrao[];
}

export interface CardapioItem extends Macros {
  tacoId: number;
  nome: string;
  gramas: number;
}

export interface Refeicao extends Macros {
  nome: string;
  itens: CardapioItem[];
}

export interface Cardapio {
  refeicoes: Refeicao[];
  totais: Macros;
  /** Diferença do total para a meta, em %. */
  desvioKcalPct: number;
  fontes: string[];
}

/** Proposta de mudança de treino feita pelo coach. Só é aplicada se o usuário aprovar. */
export interface CoachProposal {
  routineId: string;
  routineNome: string;
  adicionar: RoutineExercise[];
  removerExerciseIds: string[];
  motivo: string;
  fontes: string[];
}

export interface CoachMessage {
  id: string;
  papel: 'usuario' | 'coach';
  texto: string;
  diagnostico?: string;
  /** Ids da base de evidências que sustentam a resposta. */
  fontes?: string[];
  /** true quando a pergunta saiu do que a base de evidências cobre. */
  semEvidencia?: boolean;
  proposta?: CoachProposal;
  propostaStatus?: 'pendente' | 'aplicada' | 'recusada';
  criadoEm: number;
}
