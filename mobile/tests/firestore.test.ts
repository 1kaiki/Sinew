import { describe, expect, it } from 'vitest';

import { SEED_ROUTINES } from '@/data/seed';
import { paraSalvar } from '@/lib/diet';
import { demoDiet } from '@/lib/demo';
import { comoPadrao } from '@/lib/refeicoes';

// O Firestore recusa lista dentro de lista ("Nested arrays are not supported").
// Tudo o que o app grava precisa passar por aqui.
function listaDentroDeLista(v: unknown, dentroDeLista = false): boolean {
  if (Array.isArray(v)) return dentroDeLista || v.some((x) => listaDentroDeLista(x, true));
  if (v && typeof v === 'object') return Object.values(v).some((x) => listaDentroDeLista(x, false));
  return false;
}

describe('dados aceitos pelo Firestore', () => {
  it('refeições padrão são [{ itens }], não lista de listas', () => {
    const item = { tacoId: 1, nome: 'Pão', gramas: 50, kcal: 150, proteinaG: 4, carboG: 29, gorduraG: 1, refeicao: 0 };
    const plano = { ...demoDiet, refeicoesPadrao: paraSalvar([comoPadrao([item]), [], comoPadrao([item, item])]) };
    expect(listaDentroDeLista(plano)).toBe(false);
    expect(listaDentroDeLista({ padroes: [[item]] })).toBe(true); // o formato antigo, que dava erro
  });

  it('plano de dieta de exemplo e treinos iniciais', () => {
    expect(listaDentroDeLista(demoDiet)).toBe(false);
    expect(listaDentroDeLista(SEED_ROUTINES)).toBe(false);
  });
});
