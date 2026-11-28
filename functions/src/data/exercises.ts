// GERADO a partir de mobile/src/data/exercises.ts. Mantenha os dois iguais.
import type { Exercise, MuscleGroup } from '../types';

// Biblioteca inicial de exercícios. O backend também usa estes ids, e o
// grupo muscular de cada um alimenta as estatísticas e o mapa do corpo.
export const EXERCISES: Exercise[] = [
  // Peito
  { id: 'supino-reto-maquina', nome: 'Supino reto máquina', grupo: 'peito', secundarios: ['triceps', 'ombro-anterior'], equipamento: 'maquina' },
  { id: 'supino-inclinado-maquina', nome: 'Supino inclinado máquina', grupo: 'peito', secundarios: ['ombro-anterior', 'triceps'], equipamento: 'maquina' },
  { id: 'supino-reto-barra', nome: 'Supino reto barra', grupo: 'peito', secundarios: ['triceps', 'ombro-anterior'], equipamento: 'barra' },
  { id: 'supino-inclinado-halter', nome: 'Supino inclinado halter', grupo: 'peito', secundarios: ['ombro-anterior'], equipamento: 'halter' },
  { id: 'crucifixo-maquina', nome: 'Crucifixo máquina', grupo: 'peito', equipamento: 'maquina' },
  { id: 'crossover', nome: 'Crossover polia', grupo: 'peito', equipamento: 'polia' },
  // Costas
  { id: 'puxada-alta-aberta', nome: 'Puxada alta pegada aberta', grupo: 'costas', secundarios: ['biceps'], equipamento: 'polia' },
  { id: 'puxada-sagital', nome: 'Puxada sagital', grupo: 'costas', secundarios: ['biceps'], equipamento: 'maquina' },
  { id: 'remada-baixa-aberta', nome: 'Remada baixa pegada aberta', grupo: 'costas', secundarios: ['biceps', 'ombro-posterior'], equipamento: 'polia' },
  { id: 'remada-maquina', nome: 'Remada máquina', grupo: 'costas', secundarios: ['biceps'], equipamento: 'maquina' },
  { id: 'remada-curvada', nome: 'Remada curvada barra', grupo: 'costas', secundarios: ['biceps', 'ombro-posterior'], equipamento: 'barra' },
  { id: 'pulldown', nome: 'Pulldown braço estendido', grupo: 'costas', equipamento: 'polia' },
  // Ombro
  { id: 'desenvolvimento-maquina', nome: 'Desenvolvimento máquina', grupo: 'ombro-anterior', secundarios: ['ombro-lateral', 'triceps'], equipamento: 'maquina' },
  { id: 'desenvolvimento-halter', nome: 'Desenvolvimento halter', grupo: 'ombro-anterior', secundarios: ['ombro-lateral', 'triceps'], equipamento: 'halter' },
  { id: 'elevacao-lateral-halter', nome: 'Elevação lateral halter', grupo: 'ombro-lateral', equipamento: 'halter' },
  { id: 'elevacao-lateral-polia', nome: 'Elevação lateral polia', grupo: 'ombro-lateral', equipamento: 'polia' },
  { id: 'crucifixo-inverso', nome: 'Crucifixo inverso máquina', grupo: 'ombro-posterior', equipamento: 'maquina' },
  { id: 'face-pull', nome: 'Face pull', grupo: 'ombro-posterior', equipamento: 'polia' },
  // Braços
  { id: 'rosca-alternada-halter', nome: 'Rosca alternada halter', grupo: 'biceps', equipamento: 'halter' },
  { id: 'rosca-direta-polia', nome: 'Rosca direta barra curta polia', grupo: 'biceps', equipamento: 'polia' },
  { id: 'rosca-martelo', nome: 'Rosca martelo', grupo: 'biceps', secundarios: ['antebraco'], equipamento: 'halter' },
  { id: 'rosca-scott', nome: 'Rosca scott máquina', grupo: 'biceps', equipamento: 'maquina' },
  { id: 'triceps-triangulo-polia', nome: 'Tríceps triângulo polia', grupo: 'triceps', equipamento: 'polia' },
  { id: 'triceps-paralela-maquina', nome: 'Tríceps paralela máquina', grupo: 'triceps', secundarios: ['peito'], equipamento: 'maquina' },
  { id: 'triceps-frances', nome: 'Tríceps francês polia', grupo: 'triceps', equipamento: 'polia' },
  // Pernas
  { id: 'cadeira-extensora', nome: 'Cadeira extensora', grupo: 'quadriceps', equipamento: 'maquina' },
  { id: 'agachamento-maquina', nome: 'Agachamento máquina', grupo: 'quadriceps', secundarios: ['gluteo'], equipamento: 'maquina' },
  { id: 'leg-press-45', nome: 'Leg press 45', grupo: 'quadriceps', secundarios: ['gluteo'], equipamento: 'maquina' },
  { id: 'cadeira-flexora', nome: 'Cadeira flexora', grupo: 'posterior-coxa', equipamento: 'maquina' },
  { id: 'mesa-flexora', nome: 'Mesa flexora', grupo: 'posterior-coxa', equipamento: 'maquina' },
  { id: 'stiff', nome: 'Stiff', grupo: 'posterior-coxa', secundarios: ['gluteo'], equipamento: 'barra' },
  { id: 'adutora', nome: 'Cadeira adutora', grupo: 'adutores', equipamento: 'maquina' },
  { id: 'abdutora', nome: 'Cadeira abdutora', grupo: 'gluteo', equipamento: 'maquina' },
  { id: 'elevacao-pelvica', nome: 'Elevação pélvica', grupo: 'gluteo', secundarios: ['posterior-coxa'], equipamento: 'barra' },
  { id: 'panturrilha-sentado', nome: 'Panturrilha sentado', grupo: 'panturrilha', equipamento: 'maquina' },
  { id: 'panturrilha-leg-45', nome: 'Panturrilha no leg 45', grupo: 'panturrilha', equipamento: 'maquina' },
  // Core
  { id: 'abdominal-maquina', nome: 'Abdominal máquina', grupo: 'abdomen', equipamento: 'maquina' },
  { id: 'prancha', nome: 'Prancha', grupo: 'abdomen', equipamento: 'peso-corporal' },
];

export const MUSCLE_LABEL: Record<MuscleGroup, string> = {
  peito: 'Peito',
  costas: 'Costas',
  'ombro-anterior': 'Ombro anterior',
  'ombro-lateral': 'Ombro lateral',
  'ombro-posterior': 'Ombro posterior',
  biceps: 'Bíceps',
  triceps: 'Tríceps',
  antebraco: 'Antebraço',
  quadriceps: 'Quadríceps',
  'posterior-coxa': 'Posterior de coxa',
  gluteo: 'Glúteo',
  adutores: 'Adutores',
  panturrilha: 'Panturrilha',
  abdomen: 'Abdômen',
};

export const ALL_GROUPS = Object.keys(MUSCLE_LABEL) as MuscleGroup[];

export function findExercise(id: string): Exercise | undefined {
  return EXERCISES.find((e) => e.id === id);
}
