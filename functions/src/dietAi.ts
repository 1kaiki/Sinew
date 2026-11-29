import { HttpsError, onCall } from 'firebase-functions/v2/https';

import { ANTHROPIC_API_KEY, structured } from './ai';
import { computeDiet, MIN_DIET_AGE } from './diet';
import { consumirLimite } from './limits';
import { FOODS, findFood } from './data/taco';
import type { Cardapio, CardapioItem, DietPlan, Macros, Refeicao } from './types';

// A IA só escolhe ALIMENTOS (da TACO) e GRAMAS. Calorias e macros de cada
// item são calculados aqui com os valores da TACO (fonte: taco2011), nunca
// estimados pelo modelo. Depois as quantidades são ajustadas em proporção
// para o total bater com a meta calculada por fórmula.

const SYSTEM = `Você monta cardápios de exemplo para o app Forja, em português do Brasil.
Regras:
- Use SOMENTE alimentos da lista (pelo tacoId). Não invente alimentos.
- Informe as gramas de cada item (alimento pronto para comer, como está descrito na lista).
- Distribua a proteína entre as refeições: cerca de 20–40 g por refeição principal (jager2017-issn-proteina).
- Respeite as restrições do usuário. Se uma restrição eliminar todos os alimentos de um grupo, use outro grupo.
- Não escreva texto sobre saúde, benefícios ou promessas. Só os nomes das refeições e os itens.`;

/** Cardápios por dia por conta (custo da API). REGRA DO APP. */
const LIMITE_DIARIO_DIETA = 10;

const ALL_IDS = FOODS.map((f) => f.tacoId);
const LISTA = FOODS.map((f) => `${f.tacoId} | ${f.nome} | por 100 g: ${f.kcal} kcal, P ${f.proteinaG} g, C ${f.carboG} g, G ${f.gorduraG} g`).join('\n');

const SCHEMA = {
  type: 'object' as const,
  properties: {
    refeicoes: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          nome: { type: 'string' },
          itens: {
            type: 'array',
            minItems: 1,
            items: {
              type: 'object',
              properties: {
                tacoId: { type: 'integer', enum: ALL_IDS },
                gramas: { type: 'integer', minimum: 5, maximum: 600 },
              },
              required: ['tacoId', 'gramas'],
            },
          },
        },
        required: ['nome', 'itens'],
      },
    },
  },
  required: ['refeicoes'],
};

type Raw = { refeicoes: { nome: string; itens: { tacoId: number; gramas: number }[] }[] };

const round1 = (n: number) => Math.round(n * 10) / 10;

function item(tacoId: number, gramas: number): CardapioItem | null {
  const f = findFood(tacoId);
  if (!f) return null;
  const k = gramas / 100;
  return {
    tacoId,
    nome: f.nome,
    gramas,
    kcal: Math.round(f.kcal * k),
    proteinaG: round1(f.proteinaG * k),
    carboG: round1(f.carboG * k),
    gorduraG: round1(f.gorduraG * k),
  };
}

function sum(xs: Macros[]): Macros {
  return {
    kcal: Math.round(xs.reduce((a, x) => a + x.kcal, 0)),
    proteinaG: round1(xs.reduce((a, x) => a + x.proteinaG, 0)),
    carboG: round1(xs.reduce((a, x) => a + x.carboG, 0)),
    gorduraG: round1(xs.reduce((a, x) => a + x.gorduraG, 0)),
  };
}

function build(raw: Raw, fator = 1): Refeicao[] {
  return raw.refeicoes
    .map((r) => {
      const itens = r.itens
        .map((i) => item(i.tacoId, Math.max(5, Math.round((i.gramas * fator) / 5) * 5)))
        .filter((x): x is CardapioItem => x !== null);
      return { nome: r.nome, itens, ...sum(itens) };
    })
    .filter((r) => r.itens.length > 0);
}

export const dietSuggest = onCall({ secrets: [ANTHROPIC_API_KEY], timeoutSeconds: 120 }, async (req) => {
  const uid = req.auth?.uid;
  if (!uid) throw new HttpsError('unauthenticated', 'Faça login.');
  const p = req.data?.plan as DietPlan | undefined;
  if (!p) throw new HttpsError('invalid-argument', 'Plano ausente.');
  // Valida tudo o que entra na fórmula: valor fora da lista viraria NaN.
  const n = (v: unknown, min: number, max: number) => {
    const x = Number(v);
    return Number.isFinite(x) && x >= min && x <= max;
  };
  if (
    !['masculino', 'feminino'].includes(p.sexo) ||
    !['perder', 'manter', 'ganhar'].includes(p.objetivo) ||
    !['leve', 'ativo', 'muito-ativo'].includes(p.atividade) ||
    !n(p.idade, MIN_DIET_AGE, 100) ||
    !n(p.alturaCm, 120, 230) ||
    !n(p.pesoKg, 30, 300) ||
    !n(p.pesoMetaKg, 30, 300) ||
    !n(p.refeicoesPorDia, 3, 6)
  ) {
    throw new HttpsError('invalid-argument', 'Dados da dieta fora do esperado.');
  }
  await consumirLimite(uid, 'dieta', LIMITE_DIARIO_DIETA);

  // As metas são recalculadas aqui; o cliente não decide as calorias.
  const plan = computeDiet({
    sexo: p.sexo,
    idade: Number(p.idade),
    alturaCm: Number(p.alturaCm),
    pesoKg: Number(p.pesoKg),
    pesoMetaKg: Number(p.pesoMetaKg),
    objetivo: p.objetivo,
    atividade: p.atividade,
    refeicoesPorDia: Number(p.refeicoesPorDia),
    restricoes: String(p.restricoes ?? '').slice(0, 300),
  });

  const raw = await structured<Raw>({
    system: SYSTEM,
    name: 'montar_cardapio',
    description: 'Monta um dia de refeições usando só alimentos da lista TACO.',
    schema: SCHEMA,
    maxTokens: 2500,
    messages: [
      {
        role: 'user',
        content: `Meta do dia: ${plan.caloriasMeta} kcal, ${plan.proteinaG} g de proteína, ${plan.carboG} g de carboidrato, ${plan.gorduraG} g de gordura.
Refeições: ${plan.refeicoesPorDia}.
Restrições: ${plan.restricoes || 'nenhuma'}.

ALIMENTOS (tacoId | nome | valores por 100 g)
${LISTA}`,
      },
    ],
  });

  // Ajuste proporcional das gramas para o total de calorias bater com a meta.
  const primeiro = sum(build(raw));
  const fator = primeiro.kcal > 0 ? plan.caloriasMeta / primeiro.kcal : 1;
  const refeicoes = build(raw, Math.min(2, Math.max(0.5, fator)));
  const totais = sum(refeicoes);
  const cardapio: Cardapio = {
    refeicoes,
    totais,
    desvioKcalPct: Math.round(((totais.kcal - plan.caloriasMeta) / plan.caloriasMeta) * 1000) / 10,
    fontes: ['taco2011', 'jager2017-issn-proteina'],
  };
  return { cardapio };
});
