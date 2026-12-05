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

import { textoPorcao } from '@/lib/alimentos';

describe('medidas caseiras', () => {
  const nomeDe = (q: string, nome: string) => buscarAlimentos(q).find((a) => a.nome === nome)!;

  it('ovo, pão e mussarela têm unidade ou fatia com o peso do IBGE', () => {
    expect(nomeDe('pao de sal', 'Pão de sal').medidas[0]).toEqual({ nome: 'unidade', plural: 'unidades', gramas: 50 });
    expect(nomeDe('pao frances', 'Pão, trigo, francês').medidas[0].gramas).toBe(50);
    const ovo = buscarAlimentos('ovo cozido').find((a) => a.fonte === 'taco' && /inteiro/.test(a.nome))!;
    expect(ovo.medidas[0]).toMatchObject({ nome: 'unidade', gramas: 45 });
    expect(nomeDe('mussarela', 'Queijo, mozarela').medidas[0]).toMatchObject({ nome: 'fatia', gramas: 20 });
  });

  it('não usa medida emprestada de outro alimento', () => {
    expect(nomeDe('mussarela', 'Muçarela').medidas.map((m) => m.nome)).not.toContain('ponta de faca');
    expect(nomeDe('frango peito grelhado', 'Frango, peito, sem pele, grelhado').medidas.map((m) => m.nome)).not.toContain('coxa');
  });

  it('escreve a porção no singular e no plural', () => {
    const u = { nome: 'unidade', plural: 'unidades', gramas: 50 };
    expect(textoPorcao(1, u)).toBe('1 unidade');
    expect(textoPorcao(2, u)).toBe('2 unidades');
    expect(textoPorcao(0.5, u)).toBe('½ unidade');
    expect(textoPorcao(1.5, u)).toBe('1,5 unidades');
  });
});
