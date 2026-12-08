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

describe('bebidas', () => {
  const nomes = (q: string) => buscarAlimentos(q, { max: 5 }).map((a) => a.nome);

  it('acha coca zero escrito de vários jeitos, sem trazer cocada nem chocolate', () => {
    for (const q of ['Coca-Zero', 'coca zero', 'coca sem açúcar']) {
      const r = nomes(q);
      expect(r[0]).toBe('Coca-cola light');
      expect(r.every((n) => /cola/i.test(n) && /light|diet|zero/i.test(n))).toBe(true);
    }
    expect(nomes('coca').every((n) => /cola/i.test(n) && !/chocolate|cocada/i.test(n))).toBe(true);
  });

  it('tem lata, copo, garrafa e jarra', () => {
    const coca = buscarAlimentos('coca')[0];
    expect(coca.medidas.map((m) => m.nome)).toEqual(expect.arrayContaining(['lata de 350 ml', 'copo de 300 ml', 'garrafa de 2 litros']));
    expect(coca.medidas.find((m) => m.nome === 'lata de 350 ml')!.gramas).toBe(350);
    expect(nomes('suco jarra').length).toBeGreaterThan(0);
    expect(buscarAlimentos('suco de laranja')[0].medidas.map((m) => m.nome)).toContain('jarra de 1 litro');
    expect(buscarAlimentos('monster')[0].medidas.map((m) => m.nome)).toContain('lata de 473 ml');
  });

  it('não põe medida de bebida em comida', () => {
    expect(ALIMENTOS.find((a) => a.nome === 'Tomate, com semente, cru')!.medidas.some((m) => /lata|garrafa|jarra/.test(m.nome))).toBe(false);
    expect(ALIMENTOS.filter((a) => /em pó/.test(a.nome)).every((a) => !a.medidas.some((m) => /lata|jarra/.test(m.nome)))).toBe(true);
  });
});

describe('bebidas do rótulo', () => {
  it('acha guaraná zero e monster sem açúcar, marcados como rótulo', () => {
    const g = buscarAlimentos('guarana zero', { max: 3 });
    expect(g.some((a) => /guaran/i.test(a.nome) && /zero/i.test(a.nome) && a.fonte === 'rotulo' && a.kcal < 5 && a.liquido)).toBe(true);
    for (const q of ['monster sem açúcar', 'monster zero', 'energetico zero']) {
      const m = buscarAlimentos(q, { max: 3 });
      expect(m.some((a) => /energ/i.test(a.nome) && a.medidas.some((x) => x.nome === 'lata de 473 ml'))).toBe(true);
    }
  });
});

describe('produtos de marca (rótulo)', () => {
  const primeiro = (q: string) => buscarAlimentos(q, { max: 3 })[0];
  it('acha La Creme, Milka e Toblerone', () => {
    expect(primeiro('la creme').nome).toMatch(/l[aá] cr[eè]me/i);
    expect(primeiro('milka').nome).toMatch(/milka/i);
    expect(primeiro('toblerone').nome).toMatch(/toblerone/i);
    expect(primeiro('milka').fonte).toBe('rotulo');
  });
  it('em busca genérica as tabelas oficiais vêm primeiro', () => {
    expect(primeiro('arroz').fonte).toBe('taco');
    expect(primeiro('pao frances').fonte).not.toBe('rotulo');
  });
});
