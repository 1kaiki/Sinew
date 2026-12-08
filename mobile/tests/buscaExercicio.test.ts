import { describe, expect, it } from 'vitest';

import { EXERCISES } from '@/data/exercises';
import { combinaExercicio, termosDaBusca } from '@/lib/buscaExercicio';

const achar = (q: string) => EXERCISES.filter((e) => combinaExercicio(e, termosDaBusca(q))).map((e) => e.id);

describe('busca de exercício', () => {
  it('acha supino com halter escrito de vários jeitos', () => {
    for (const q of ['supino halter', 'supino reto halter', 'Supino com halteres', 'halter supino', 'supinos halteres']) {
      expect(achar(q)).toContain('supino-reto-halter');
    }
    expect(achar('supino halter').every((id) => id.includes('halter'))).toBe(true);
  });

  it('procura também no músculo e no equipamento', () => {
    expect(achar('peito halter')).toEqual(expect.arrayContaining(['supino-reto-halter', 'crucifixo-reto-halter']));
    expect(achar('rosca biceps').length).toBeGreaterThan(5);
  });

  it('sem texto mostra tudo', () => {
    expect(achar('').length).toBe(EXERCISES.length);
  });
});
