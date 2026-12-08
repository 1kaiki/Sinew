import { describe, expect, it } from 'vitest';

import { ageFrom, basalKcal, computeDiet, MIN_DIET_AGE, MIN_KCAL } from '@/lib/diet';
import type { DietInput } from '@/lib/types';

const kaiki: DietInput = {
  sexo: 'masculino',
  idade: 18,
  alturaCm: 178,
  pesoKg: 76.5,
  pesoMetaKg: 72,
  objetivo: 'perder',
  atividade: 'ativo',
  refeicoesPorDia: 4,
  restricoes: '',
};

describe('dieta (fórmulas com fonte)', () => {
  it('Mifflin-St Jeor bate com a conta à mão', () => {
    // 10*76,5 + 6,25*178 - 5*18 + 5 = 1792,5
    expect(basalKcal(kaiki)).toBe(1793);
    // feminino: -161 no lugar de +5
    expect(basalKcal({ ...kaiki, sexo: 'feminino' })).toBe(1627);
  });

  it('perder gordura: déficit de 0,7% do peso por semana e 2,2 g/kg de proteína', () => {
    const d = computeDiet(kaiki);
    expect(d.gastoTotalKcal).toBe(3156); // 1793 * 1,76
    expect(d.caloriasMeta).toBe(2570); // 3156 - 76,5*0,007*7700/7, arredondado a 10
    expect(d.proteinaG).toBe(168);
    expect(d.gorduraG).toBe(71); // 25% de 2570 / 9
    expect(d.carboG).toBe(315);
    expect(d.semanasEstimadas).toBe(8);
    expect(d.fontes).toEqual(expect.arrayContaining(['frankenfield2005-tmb', 'fao2004-energia', 'garthe2011-perda', 'jager2017-issn-proteina']));
  });

  it('macros somam a meta (diferença só de arredondamento)', () => {
    for (const objetivo of ['perder', 'manter', 'ganhar'] as const) {
      const d = computeDiet({ ...kaiki, objetivo, pesoMetaKg: objetivo === 'ganhar' ? 80 : 72 });
      const soma = d.proteinaG * 4 + d.carboG * 4 + d.gorduraG * 9;
      expect(Math.abs(soma - d.caloriasMeta)).toBeLessThanOrEqual(12);
    }
  });

  it('ganhar massa: superávit de 10% e 1,6 g/kg', () => {
    const d = computeDiet({ ...kaiki, objetivo: 'ganhar', pesoMetaKg: 80 });
    expect(d.caloriasMeta).toBe(Math.round((3156 * 1.1) / 10) * 10);
    expect(d.proteinaG).toBe(Math.round(76.5 * 1.6));
    expect(d.fontes).toContain('iraki2019-ganho');
  });

  it('nunca desce do piso de calorias (aha2013-minimo)', () => {
    const d = computeDiet({ ...kaiki, sexo: 'feminino', pesoKg: 45, alturaCm: 150, idade: 60, atividade: 'leve', pesoMetaKg: 40 });
    expect(d.caloriasMeta).toBe(MIN_KCAL.feminino);
    expect(d.fontes).toContain('aha2013-minimo');
  });

  it('manter não tem prazo e meta = gasto', () => {
    const d = computeDiet({ ...kaiki, objetivo: 'manter' });
    expect(d.caloriasMeta).toBe(3160);
    expect(d.semanasEstimadas).toBeNull();
  });

  it('idade: aniversário ainda não chegou conta um ano a menos', () => {
    expect(ageFrom('2008-03-15', new Date(2026, 2, 14))).toBe(17);
    expect(ageFrom('2008-03-15', new Date(2026, 2, 15))).toBe(18);
    expect(MIN_DIET_AGE).toBe(18);
  });
});

import { waterGoal } from '@/lib/diet';

describe('meta de água (efsa2010-agua, acsm2007-hidratacao)', () => {
  const homem = { sexo: 'masculino' as const, atividade: 'leve' as const, pesoKg: 80 };
  it('referência da EFSA para quem é leve ou moderado', () => {
    expect(waterGoal(homem).ml).toBe(2000);
    expect(waterGoal({ ...homem, sexo: 'feminino' }).ml).toBe(1600);
  });
  it('sobe com o nível de atividade e no dia de treino', () => {
    expect(waterGoal({ ...homem, atividade: 'ativo' })).toMatchObject({ ml: 2200, atividade: 200 });
    expect(waterGoal({ ...homem, atividade: 'muito-ativo' }).ml).toBe(2800);
    expect(waterGoal(homem, true)).toMatchObject({ ml: 2400, treino: 400 });
  });
  it('meta escolhida vale no lugar da conta, e o treino ainda soma', () => {
    expect(waterGoal({ ...homem, aguaMetaMl: 3000 }, true)).toMatchObject({ ml: 3400, escolhida: true });
  });
});
