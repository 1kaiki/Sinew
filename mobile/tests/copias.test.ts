import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

// As regras de cálculo existem em duas cópias (app e backend). Se alguém
// mudar uma e esquecer a outra, este teste falha.

const raiz = resolve(__dirname, '../..');
const ler = (p: string) => readFileSync(resolve(raiz, p), 'utf8');
const normaliza = (s: string) =>
  s
    .split('\n')
    .filter((l) => !/^\/\/ (Cópia|GERADO|Tipos compartilhados|\(watch|ser replicadas)/.test(l))
    .join('\n')
    .replace(/@\/lib\//g, './')
    .replace(/@\/data\//g, './data/')
    .replace(/'\.\.\/types'/g, "'./types'")
    .trim();

describe('cópias app x backend', () => {
  for (const [a, b] of [
    ['mobile/src/lib/stats.ts', 'functions/src/stats.ts'],
    ['mobile/src/lib/diet.ts', 'functions/src/diet.ts'],
    ['mobile/src/lib/types.ts', 'functions/src/types.ts'],
  ]) {
    it(`${a} = ${b}`, () => expect(normaliza(ler(a))).toBe(normaliza(ler(b))));
  }
  for (const f of ['evidence', 'exercises', 'taco']) {
    it(`data/${f}.ts igual nos dois`, () => {
      const tipos = (x: string) => x.replace(/from '[^']*types'/g, "from 'types'");
      const app = tipos(normaliza(ler(`mobile/src/data/${f}.ts`)));
      const fn = tipos(normaliza(ler(`functions/src/data/${f}.ts`)));
      expect(app.replace(/^.*Cópia.*$/m, '')).toBe(fn.replace(/^.*Cópia.*$/m, ''));
    });
  }

  it('toda fonte citada nos comentários existe na base', () => {
    const ids = new Set([...ler('mobile/src/data/evidence.ts').matchAll(/id: '([a-z0-9-]+)'/g)].map((m) => m[1]));
    const citados = ['mobile/src/lib/stats.ts', 'mobile/src/lib/diet.ts', 'mobile/src/lib/body.ts', 'mobile/src/lib/templates.ts', 'mobile/src/app/treino/[id].tsx', 'mobile/src/lib/routines.ts', 'mobile/src/app/ajustes.tsx', 'mobile/src/app/montar.tsx', 'mobile/src/app/(tabs)/perfil/dieta.tsx']
      .flatMap((f) => [...ler(f).matchAll(/\(([a-z]+\d{4}-[a-z0-9-]+)\)/g)].map((m) => m[1]));
    expect(citados.length).toBeGreaterThan(5);
    for (const id of citados) expect(ids.has(id), id).toBe(true);
  });
});
