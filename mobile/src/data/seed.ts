import type { MuscleGroup, Routine, RoutineExercise } from '@/lib/types';

// Divisão de treino inicial (a do Kaiki). Usada como modelo no onboarding
// e espelhada em watch/utils/routines.js para o relógio funcionar sozinho.
// Padrão: as duas últimas séries são válidas (descanso de 2 min); as
// anteriores são de preparação (descanso de 1 min).

const DESCANSO_PREP = 60;
const DESCANSO_VALIDA = 120;

function ex(
  exerciseId: string,
  nome: string,
  grupo: MuscleGroup,
  totalSeries: number,
  cargaAlvoKg: number,
  repsAlvo: number,
  nota?: string,
): RoutineExercise {
  return {
    exerciseId,
    nome,
    grupo,
    seriesPrep: totalSeries - 2,
    seriesValidas: 2,
    descansoPrepSeg: DESCANSO_PREP,
    descansoValidaSeg: DESCANSO_VALIDA,
    cargaAlvoKg,
    repsAlvo,
    ...(nota ? { nota } : {}),
  };
}

export const SEED_ROUTINES: Routine[] = [
  {
    id: 'bto',
    nome: 'BTO',
    descricao: 'Bíceps, tríceps e ombro',
    ordem: 0,
    exercicios: [
      ex('elevacao-lateral-halter', 'Elevação lateral halter', 'ombro-lateral', 4, 9, 11),
      ex('rosca-alternada-halter', 'Rosca alternada halter', 'biceps', 4, 12, 9),
      ex('triceps-triangulo-polia', 'Tríceps triângulo polia', 'triceps', 4, 50, 8),
      ex('rosca-direta-polia', 'Rosca direta barra curta polia', 'biceps', 4, 45, 8),
      ex('triceps-paralela-maquina', 'Tríceps paralela máquina', 'triceps', 4, 60, 12),
      ex('desenvolvimento-maquina', 'Desenvolvimento máquina', 'ombro-anterior', 4, 40, 10),
    ],
  },
  {
    id: 'pc',
    nome: 'PC',
    descricao: 'Peito e costas',
    ordem: 1,
    exercicios: [
      ex('crucifixo-maquina', 'Crucifixo máquina', 'peito', 5, 70, 8),
      ex('puxada-alta-aberta', 'Puxada alta pegada aberta', 'costas', 5, 50, 8),
      ex('supino-inclinado-maquina', 'Supino inclinado máquina', 'peito', 4, 27.5, 6),
      ex('remada-baixa-aberta', 'Remada baixa pegada aberta', 'costas', 4, 50, 10),
    ],
  },
  {
    id: 'lower-1',
    nome: 'Lower 1',
    descricao: 'Pernas',
    ordem: 2,
    exercicios: [
      ex('cadeira-extensora', 'Cadeira extensora', 'quadriceps', 5, 80, 8),
      ex('cadeira-flexora', 'Cadeira flexora', 'posterior-coxa', 4, 50, 10),
      ex('adutora', 'Cadeira adutora', 'adutores', 4, 80, 6),
      ex('panturrilha-sentado', 'Panturrilha sentado', 'panturrilha', 4, 30, 8),
      ex('agachamento-maquina', 'Agachamento máquina', 'quadriceps', 4, 70, 12),
    ],
  },
  {
    id: 'upper',
    nome: 'Upper',
    descricao: 'Superiores completo',
    ordem: 3,
    exercicios: [
      ex('puxada-sagital', 'Puxada sagital', 'costas', 5, 25, 6),
      ex('crucifixo-maquina', 'Crucifixo máquina', 'peito', 5, 70, 8),
      ex('remada-maquina', 'Remada máquina', 'costas', 4, 50, 8),
      ex('supino-reto-maquina', 'Supino reto máquina', 'peito', 4, 0, 8, 'Definir a carga'),
      ex('desenvolvimento-maquina', 'Desenvolvimento máquina', 'ombro-anterior', 4, 40, 8),
      ex('rosca-alternada-halter', 'Rosca alternada halter', 'biceps', 4, 12, 9),
      ex('triceps-triangulo-polia', 'Tríceps triângulo polia', 'triceps', 4, 50, 8),
      ex('elevacao-lateral-halter', 'Elevação lateral halter', 'ombro-lateral', 4, 9, 11),
    ],
  },
  {
    id: 'lower-2',
    nome: 'Lower 2',
    descricao: 'Pernas',
    ordem: 4,
    exercicios: [
      ex('cadeira-extensora', 'Cadeira extensora', 'quadriceps', 5, 80, 8),
      ex('cadeira-flexora', 'Cadeira flexora', 'posterior-coxa', 4, 50, 8),
      ex('stiff', 'Stiff', 'posterior-coxa', 4, 0, 10, 'Confirmar o exercício de posterior e a carga'),
      ex('agachamento-maquina', 'Agachamento máquina', 'quadriceps', 4, 70, 12),
      ex('panturrilha-leg-45', 'Panturrilha no leg 45', 'panturrilha', 4, 60, 6),
    ],
  },
];
