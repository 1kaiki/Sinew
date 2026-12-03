import { slug } from './format';
import type { Routine } from './types';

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
