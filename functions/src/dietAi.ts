import { FieldPath, getFirestore } from 'firebase-admin/firestore';
import { HttpsError, onCall } from 'firebase-functions/v2/https';

import { ANTHROPIC_API_KEY, semCobranca, structured } from './ai';
import { computeDiet, itensComidos, mealNames, MIN_DIET_AGE, padroesDoPlano } from './diet';
import { contar, DIAS_CONSUMO, diaId } from './dietContext';
import { consumirLimite, devolverLimite, exigirAutorizacaoIA } from './limits';
import { FOODS, findFood } from './data/taco';
import type { Cardapio, CardapioItem, DietPlan, FoodLogDay, Macros, Refeicao } from './types';

// A IA só escolhe ALIMENTOS (da TACO) e GRAMAS. Calorias e macros de cada
// item são calculados aqui com os valores da TACO (fonte: taco2011), nunca
// estimados pelo modelo. Depois as quantidades são ajustadas em proporção
// para o total bater com a meta calculada por fórmula.

const SYSTEM = `Você monta cardápios de exemplo para o app Sinew, em português do Brasil.
Regras:
- Use SOMENTE alimentos da lista (pelo tacoId). Não invente alimentos.
- Monte exatamente as refeições pedidas, com os nomes pedidos, na ordem.
- Toda refeição precisa de pelo menos uma fonte de proteína da lista (carne, frango, peixe, ovo, leite e derivados ou leguminosa), para chegar perto da proteína por refeição pedida (schoenfeld2018-refeicao).
- Prefira combinações comuns no Brasil (arroz e feijão, pão com ovo, frutas, legumes) e de 2 a 5 itens por refeição.
- Informe as gramas de cada item já pronto para comer. As gramas serão ajustadas depois pelo app para bater as metas; capriche nas combinações.
- Respeite as restrições do usuário. Se uma restrição eliminar todos os alimentos de um grupo, use outro grupo.
- Não escreva texto sobre saúde, benefícios ou promessas. Só os itens.`;


/** Cardápios por dia por conta (custo da API). REGRA DO APP. */
const LIMITE_DIARIO_DIETA = 10;

// Só alimentos prontos para comer entram no cardápio (campo cardapio da TACO).
const OPCOES = FOODS.filter((f) => f.cardapio);
const ALL_IDS = OPCOES.map((f) => f.tacoId);
const LISTA = OPCOES.map((f) => `${f.tacoId} | ${f.nome} | por 100 g: ${f.kcal} kcal, P ${f.proteinaG} g, C ${f.carboG} g, G ${f.gorduraG} g`).join('\n');

// Formato da resposta (saída estruturada). A API não aceita minItems nem
// minimum/maximum: as gramas são limitadas em limpar() e refeição vazia sai em build().
const SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: {
    refeicoes: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        properties: {
          nome: { type: 'string' },
          itens: {
            type: 'array',
            items: {
              type: 'object',
              additionalProperties: false,
              properties: {
                tacoId: { type: 'integer', enum: ALL_IDS },
                gramas: { type: 'integer', description: 'Entre 5 e 600.' },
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

/** System + lista da TACO: igual em toda chamada, então fica em cache na API. */
const SYSTEM_COMPLETO = `${SYSTEM}

ALIMENTOS (tacoId | nome | valores por 100 g)
${LISTA}`;

/** Só alimentos da lista e gramas entre 5 e 600, seja o que for que a IA mandar. */
function limpar(raw: Raw): Raw {
  const ids = new Set(ALL_IDS);
  return {
    refeicoes: (Array.isArray(raw?.refeicoes) ? raw.refeicoes : []).map((r) => ({
      nome: String(r?.nome ?? ''),
      itens: (Array.isArray(r?.itens) ? r.itens : [])
        .filter((i) => ids.has(Number(i?.tacoId)))
        .map((i) => ({ tacoId: Number(i.tacoId), gramas: Math.max(5, Math.min(600, Math.round(Number(i.gramas) || 100))) })),
    })),
  };
}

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

/** Item é fonte de proteína quando 35%+ das calorias dele vêm de proteína. REGRA DO APP. */
const FONTE_PROTEINA = 0.35;
const LIMITE_ESCALA = { min: 0.4, max: 2.5 };
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const grams = (g: number) => Math.max(5, Math.round(g / 5) * 5);

/**
 * Ajusta as gramas de uma refeição para bater calorias e proteína ao mesmo
 * tempo: escala separada para as fontes de proteína (a) e o resto (b),
 * resolvendo o sistema de 2 equações. Sem as duas classes, escala tudo
 * igual pelas calorias.
 */
export function solveMeal(itens: { tacoId: number; gramas: number }[], kcalAlvo: number, protAlvo: number) {
  const foods = itens.map((i) => ({ ...i, f: findFood(i.tacoId) })).filter((x) => x.f);
  const isProt = (f: NonNullable<ReturnType<typeof findFood>>) => f.kcal > 0 && (f.proteinaG * 4) / f.kcal >= FONTE_PROTEINA;
  const tot = (xs: typeof foods) => ({
    k: xs.reduce((a, x) => a + (x.f!.kcal * x.gramas) / 100, 0),
    p: xs.reduce((a, x) => a + (x.f!.proteinaG * x.gramas) / 100, 0),
  });
  const A = tot(foods.filter((x) => isProt(x.f!)));
  const B = tot(foods.filter((x) => !isProt(x.f!)));
  let a = 1;
  let b = 1;
  const det = A.k * B.p - B.k * A.p;
  if (A.k > 0 && B.k > 0 && Math.abs(det) > 1e-6) {
    a = (kcalAlvo * B.p - B.k * protAlvo) / det;
    b = (A.k * protAlvo - kcalAlvo * A.p) / det;
  }
  if (!(a > 0 && b > 0) || !Number.isFinite(a) || !Number.isFinite(b)) {
    const s = A.k + B.k > 0 ? kcalAlvo / (A.k + B.k) : 1;
    a = s;
    b = s;
  }
  a = clamp(a, LIMITE_ESCALA.min, LIMITE_ESCALA.max);
  b = clamp(b, LIMITE_ESCALA.min, LIMITE_ESCALA.max);
  return foods.map((x) => ({ tacoId: x.tacoId, gramas: grams(x.gramas * (isProt(x.f!) ? a : b)) }));
}

function build(raw: Raw, plan: { caloriasMeta: number; proteinaPorRefeicaoG: number; refeicoesPorDia: number }): Refeicao[] {
  const nomes = mealNames(plan.refeicoesPorDia);
  const kcalDe = (r: Raw['refeicoes'][number]) => r.itens.reduce((a, i) => a + ((findFood(i.tacoId)?.kcal ?? 0) * i.gramas) / 100, 0);
  const totalIA = raw.refeicoes.reduce((a, r) => a + kcalDe(r), 0) || 1;
  return raw.refeicoes
    .slice(0, nomes.length)
    .map((r, idx) => {
      // As calorias seguem o tamanho que a IA deu a cada refeição; a proteína é dividida igual.
      const kcalAlvo = (plan.caloriasMeta * kcalDe(r)) / totalIA;
      const itens = solveMeal(r.itens, kcalAlvo, plan.proteinaPorRefeicaoG)
        .map((i) => item(i.tacoId, i.gramas))
        .filter((x): x is CardapioItem => x !== null);
      return { nome: nomes[idx], itens, ...sum(itens) };
    })
    .filter((r) => r.itens.length > 0);
}

/**
 * Rotina alimentar da pessoa: refeições padrão e os alimentos mais anotados
 * nos últimos 14 dias (só o que foi marcado como comido). Só nomes; os
 * valores do cardápio continuam vindo da TACO.
 */
async function habitosDoUsuario(uid: string, nomes: string[]) {
  const user = getFirestore().collection('users').doc(uid);
  const agora = Date.now();
  const [dietSnap, foodSnap] = await Promise.all([
    user.collection('diet').doc('current').get(),
    user.collection('foodLog').where(FieldPath.documentId(), '>=', diaId(agora - DIAS_CONSUMO * 86400000)).get(),
  ]);
  const padroes = padroesDoPlano(dietSnap.data() as DietPlan | undefined);
  const linhas = nomes
    .map((nome, ri) => (padroes[ri]?.length ? `${nome}: ${padroes[ri].map((i) => i.nome).join('; ')}` : ''))
    .filter(Boolean);
  const comidos = foodSnap.docs.flatMap((d) => itensComidos(d.data() as FoodLogDay).map((i) => i.nome));
  const frequentes = contar(comidos).slice(0, 20);
  if (frequentes.length) linhas.push(`Mais anotados nas últimas 2 semanas: ${frequentes.join('; ')}`);
  return linhas.join('\n');
}

export const dietSuggest = onCall({ secrets: [ANTHROPIC_API_KEY], timeoutSeconds: 300 }, async (req) => {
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
    !n(p.refeicoesPorDia, 3, 6) ||
    !n(p.ajusteKcal ?? 0, -750, 750)
  ) {
    throw new HttpsError('invalid-argument', 'Dados da dieta fora do esperado.');
  }
  await exigirAutorizacaoIA(uid);
  const limiteRef = await consumirLimite(uid, 'dieta', LIMITE_DIARIO_DIETA);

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
    ajusteKcal: Number(p.ajusteKcal ?? 0),
  });
  const nomes = mealNames(plan.refeicoesPorDia);
  const habitos = await habitosDoUsuario(uid, nomes).catch(() => '');

  let refeicoes: Refeicao[];
  try {
    const raw = await structured<Raw>({
      system: SYSTEM_COMPLETO,
      schema: SCHEMA,
      messages: [
        {
          role: 'user',
          content: `Meta do dia: ${plan.caloriasMeta} kcal, ${plan.proteinaG} g de proteína, ${plan.carboG} g de carboidrato, ${plan.gorduraG} g de gordura.
Refeições (nesta ordem): ${nomes.join(', ')}.
Proteína por refeição: cerca de ${plan.proteinaPorRefeicaoG} g.
Restrições: ${plan.restricoes || 'nenhuma'}.${habitos ? `\n\nO QUE A PESSOA COSTUMA COMER (prefira os equivalentes da lista, para o cardápio parecer com a rotina dela):\n${habitos}` : ''}`,
        },
      ],
    });
    // Gramas ajustadas refeição por refeição para bater calorias e proteína.
    refeicoes = build(limpar(raw), plan);
    if (refeicoes.length === 0) throw new HttpsError('internal', 'A IA não montou nenhuma refeição. Tente de novo.');
  } catch (e) {
    // Falhou: o limite do dia só volta se a API não chegou a responder (nada foi cobrado).
    if (semCobranca(e)) await devolverLimite(limiteRef, 'dieta');
    throw e instanceof HttpsError ? e : new HttpsError('internal', 'Não deu pra montar o cardápio. Tente de novo.');
  }
  const totais = sum(refeicoes);
  const cardapio: Cardapio = {
    refeicoes,
    totais,
    desvioKcalPct: Math.round(((totais.kcal - plan.caloriasMeta) / plan.caloriasMeta) * 1000) / 10,
    fontes: ['taco2011', 'schoenfeld2018-refeicao'],
  };
  return { cardapio };
});
