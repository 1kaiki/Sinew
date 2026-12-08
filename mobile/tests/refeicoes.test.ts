import { describe, expect, it } from 'vitest';

import { EXTRA, itensComidos } from '@/lib/diet';
import { adicionar, comoPadrao, extras, igualAoPadrao, marcar, refeicoesDoDia, remover } from '@/lib/refeicoes';
import type { FoodLogItem, ItemPadrao } from '@/lib/types';

const item = (tacoId: number, kcal: number, refeicao = 0): FoodLogItem => ({ tacoId, nome: `a${tacoId}`, gramas: 100, kcal, proteinaG: 10, carboG: 0, gorduraG: 0, refeicao });
const padrao = (tacoId: number, kcal: number): ItemPadrao => comoPadrao([item(tacoId, kcal)])[0];
const padroes = [[padrao(1, 300), padrao(2, 100)], [padrao(3, 600)]];
const kcal = (d: { itens: FoodLogItem[]; concluidas?: number[] }) => itensComidos(d).reduce((a, i) => a + i.kcal, 0);

describe('refeições com padrão, marcar comido e extras', () => {
  const vazio = { itens: [], concluidas: [] };

  it('padrão aparece todo dia mas não conta até marcar', () => {
    const r = refeicoesDoDia(vazio, padroes, 2);
    expect(r[0]).toMatchObject({ doPadrao: true, concluida: false });
    expect(r[0].itens.map((i) => i.tacoId)).toEqual([1, 2]);
    expect(kcal(vazio)).toBe(0);
  });

  it('marcar copia o padrão para o dia e passa a contar', () => {
    const d = marcar(vazio, padroes, 0, true);
    expect(d.concluidas).toEqual([0]);
    expect(kcal(d)).toBe(400);
    expect(refeicoesDoDia(d, padroes, 2)[0]).toMatchObject({ doPadrao: false, concluida: true });
    const desmarcado = marcar(d, padroes, 0, false);
    expect(kcal(desmarcado)).toBe(0);
  });

  it('mudar a refeição no dia não mexe no padrão', () => {
    const d = remover(vazio, padroes, 0, 1); // tira o item 2 só hoje
    expect(d.itens.map((i) => i.tacoId)).toEqual([1]);
    expect(padroes[0]).toHaveLength(2);
    const com = adicionar(d, padroes, 0, item(9, 50));
    expect(refeicoesDoDia(com, padroes, 2)[0].itens.map((i) => i.tacoId)).toEqual([1, 9]);
    expect(igualAoPadrao(refeicoesDoDia(com, padroes, 2)[0].itens, padroes[0])).toBe(false);
  });

  it('comi a mais sempre conta e só vale no dia', () => {
    const d = adicionar(vazio, padroes, EXTRA, item(7, 250));
    expect(extras(d)).toHaveLength(1);
    expect(kcal(d)).toBe(250);
    expect(kcal(remover(d, padroes, EXTRA, 0))).toBe(0);
  });

  it('dia anotado antes (sem concluidas) continua contando tudo', () => {
    const antigo = { itens: [item(1, 300, 0), item(3, 600, 1)] };
    expect(kcal(antigo)).toBe(900);
    // Ao mexer, as refeições que tinham itens continuam marcadas.
    expect(adicionar(antigo, padroes, EXTRA, item(7, 100)).concluidas).toEqual([0, 1]);
  });
});
