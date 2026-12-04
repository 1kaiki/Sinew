import { describe, expect, it } from 'vitest';

import { ALIMENTOS, acharAlimento, buscarAlimentos } from '@/lib/alimentos';
import { FOODS } from '@/data/taco';

describe('alimentos do diário (TACO + IBGE)', () => {
  it('junta as duas tabelas sem repetir id', () => {
    expect(ALIMENTOS.length).toBeGreaterThan(FOODS.length + 1000);
    expect(new Set(ALIMENTOS.map((a) => a.tacoId)).size).toBe(ALIMENTOS.length);
  });

  it("acha pão d'água pelo nome regional, com ou sem apóstrofo", () => {
    for (const q of ["pão d'água", 'pao dagua', 'pão d´água', 'cacetinho']) {
      const nomes = buscarAlimentos(q).map((a) => a.nome);
      expect(nomes).toContain('Pão de sal');
      expect(nomes).toContain('Pão, trigo, francês');
    }
  });

  it('entende outros nomes populares', () => {
    expect(buscarAlimentos('aipim').some((a) => /mandioca/i.test(a.nome))).toBe(true);
    expect(buscarAlimentos('bergamota').some((a) => /tangerina/i.test(a.nome))).toBe(true);
    expect(buscarAlimentos('bolacha').some((a) => /biscoito/i.test(a.nome))).toBe(true);
  });

  it('traz pratos e preparos que a TACO não tem', () => {
    expect(buscarAlimentos('feijao tropeiro').length).toBeGreaterThan(0);
    expect(buscarAlimentos('frango frito').some((a) => a.fonte === 'ibge')).toBe(true);
  });

  it('filtra por categoria e acha pelo id salvo no diário', () => {
    const frutas = buscarAlimentos('', { cat: 3, max: 500 });
    expect(frutas.length).toBeGreaterThan(50);
    expect(frutas.every((a) => a.cat === 3)).toBe(true);
    const sal = buscarAlimentos('pao de sal')[0];
    expect(acharAlimento(sal.tacoId)?.nome).toBe(sal.nome);
  });

  it('itens do IBGE nunca entram no cardápio da IA', () => {
    expect(ALIMENTOS.filter((a) => a.fonte === 'ibge').every((a) => !a.cardapio)).toBe(true);
  });
});
