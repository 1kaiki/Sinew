import { describe, expect, it } from 'vitest';

import { anilhasDoLado, fraseMontagem, montagem } from '@/lib/anilhas';

describe('montagem da carga', () => {
  it('barra: tira os 20 kg da barra e divide pelos lados', () => {
    const m = montagem('supino-reto-barra', 80);
    expect(m).toMatchObject({ tipo: 'barra', lado: [25, 5], sobra: 0 });
    expect(fraseMontagem(m)).toBe('Cada lado: 1 de 25 e 1 de 5');
    expect(fraseMontagem(montagem('supino-reto-barra', 100))).toBe('Cada lado: 1 de 25 e 1 de 15');
    expect(fraseMontagem(montagem('supino-reto-barra', 62.5))).toBe('Cada lado: 1 de 20 e 1 de 1,25');
    expect(fraseMontagem(montagem('supino-reto-barra', 20))).toBe('Só a barra');
  });

  it('carga anotada por lado não desconta a barra', () => {
    expect(fraseMontagem(montagem('supino-reto-barra', 30, true))).toBe('Cada lado: 1 de 25 e 1 de 5');
  });

  it('o que não fecha com as anilhas aparece como falta', () => {
    expect(anilhasDoLado(21)).toEqual({ lado: [20], sobra: 1 });
    expect(fraseMontagem(montagem('supino-reto-barra', 62))).toContain('faltam 1 kg por lado');
  });

  it('halter, máquina e peso do corpo', () => {
    expect(fraseMontagem(montagem('supino-reto-halter', 26))).toBe('Pegue o par de 26 kg');
    expect(fraseMontagem(montagem('cadeira-extensora', 40))).toBe('Pino em 40 kg');
    expect(fraseMontagem(montagem('barra-fixa-pronada', 10))).toBe('1 de 10 no cinto');
    expect(fraseMontagem(montagem('barra-fixa-pronada', 0))).toBe('Só o peso do corpo');
    expect(montagem('meu-exercicio', 30).tipo).toBe('simples');
  });
});
