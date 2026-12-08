import { describe, expect, it } from 'vitest';

import { traduzir } from '@/lib/erros';

describe('erros do servidor em português', () => {
  const erro = (code: string, message: string) => Object.assign(new Error(message), { code });
  it('servidor fora do ar vira frase clara, em qualquer formato do SDK', () => {
    for (const e of [erro('functions/internal', 'internal'), erro('internal', 'internal [0]'), erro('functions/not-found', 'not-found'), erro('unavailable', 'unavailable')]) {
      expect(traduzir(e)).toMatch(/ainda não está no ar/);
    }
  });
  it('mensagem do backend passa como está', () => {
    expect(traduzir(erro('functions/resource-exhausted', 'Você usou as 20 perguntas de hoje.'))).toBe('Você usou as 20 perguntas de hoje.');
  });
});
