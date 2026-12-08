import { EQUIPAMENTO_LABEL, MUSCLE_LABEL } from '@/data/exercises';
import { slug } from '@/lib/format';
import type { Exercise } from '@/lib/types';

// Busca da tela de escolher exercício: cada palavra pode estar em qualquer
// lugar do nome, do músculo ou do equipamento ("supino halter" acha "Supino
// reto halter"). Plural vira singular ("halteres" acha "halter").

/** Nomes que as pessoas usam e o catálogo escreve de outro jeito. */
const SINONIMOS: Record<string, string> = {
  haltere: 'halter',
  dumbbell: 'halter',
  barbell: 'barra',
  cabo: 'polia',
  cross: 'crossover',
  pulley: 'polia',
  ombros: 'ombro',
  pernas: 'perna',
};

function radical(p: string) {
  if (SINONIMOS[p]) return SINONIMOS[p];
  if (p.length > 4 && p.endsWith('eres')) return p.slice(0, -2); // halteres -> halter
  if (p.length > 3 && p.endsWith('s') && !p.endsWith('ps')) return p.slice(0, -1); // supinos -> supino; biceps fica
  return p;
}

export function termosDaBusca(q: string) {
  return slug(q)
    .split('-')
    .filter((t) => t && t !== 'de' && t !== 'com' && t !== 'no' && t !== 'na')
    .map(radical);
}

/** Todas as palavras da busca aparecem no nome, no músculo ou no equipamento. */
export function combinaExercicio(e: Pick<Exercise, 'nome' | 'grupo' | 'equipamento'>, termos: string[]) {
  if (!termos.length) return true;
  const texto = slug(`${e.nome} ${MUSCLE_LABEL[e.grupo]} ${EQUIPAMENTO_LABEL[e.equipamento] ?? ''}`);
  return termos.every((t) => texto.includes(t));
}
