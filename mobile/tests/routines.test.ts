import { describe, expect, it } from 'vitest';

import { copiaDeTreino } from '@/lib/routines';
import type { Routine } from '@/lib/types';

const treino = (id: string, nome: string, ordem = 0): Routine => ({ id, nome, ordem, exercicios: [] }) as unknown as Routine;

describe('copiaDeTreino', () => {
  it('numera a cópia e manda para o fim', () => {
    const todos = [treino('upper-1', 'Upper 1'), treino('lower-1', 'Lower 1', 1)];
    const c = copiaDeTreino(todos[0], todos);
    expect(c.nome).toBe('Upper 1 (2)');
    expect(c.ordem).toBe(2);
    expect(todos.some((r) => r.id === c.id)).toBe(false);
  });

  it('pula números já usados e respeita 12 caracteres', () => {
    const todos = [treino('a', 'Peito e Ombro'), treino('b', 'Peito e (2)')];
    const c = copiaDeTreino(todos[0], todos);
    expect(c.nome.length).toBeLessThanOrEqual(12);
    expect(c.nome).toBe('Peito e (3)');
  });
});
