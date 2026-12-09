// Cópia de mobile/src/lib/diet.ts — mantenha as duas iguais.
import type { ActivityLevel, DietInput, DietPlan, ItemPadrao, RefeicaoPadrao } from './types';

// Calorias e macros saem SÓ de fórmulas com fonte (ids em data/evidence.ts).
// A IA nunca decide estas metas: ela só monta o cardápio dentro delas, e o
// backend confere as calorias de cada alimento pela tabela TACO.

/**
 * Nível de atividade física (PAL) da FAO/WHO/UNU 2004. Usamos os valores
 * médios de exemplo de cada categoria. Fonte: fao2004-energia.
 */
export const ACTIVITY_PAL: Record<ActivityLevel, number> = {
  leve: 1.53, // sedentário ou leve (faixa 1,40–1,69)
  ativo: 1.76, // ativo ou moderadamente ativo (1,70–1,99)
  'muito-ativo': 2.25, // vigoroso (2,00–2,40)
};

export const ACTIVITY_LABEL: Record<ActivityLevel, string> = {
  leve: 'Leve: trabalho sentado, pouca atividade fora do treino',
  ativo: 'Ativo: em pé ou caminhando boa parte do dia',
  'muito-ativo': 'Muito ativo: trabalho físico pesado',
};

/**
 * Idade mínima para o cálculo: as equações de metabolismo foram validadas em
 * adultos (frankenfield2005-tmb). Abaixo disso o app não calcula.
 */
export const MIN_DIET_AGE = 18;

/** Piso de segurança (aha2013-minimo). */
export const MIN_KCAL = { masculino: 1500, feminino: 1200 } as const;

/** Perda semanal padrão: 0,7% do peso (garthe2011-perda; dentro de 0,5–1% de helms2014-dieta). */
export const LOSS_RATE_PER_WEEK = 0.007;
/** Superávit no ganho: 10% do gasto, ponta conservadora de 10–20% (iraki2019-ganho). */
export const SURPLUS_FRACTION = 0.1;
/** Gordura: 25% das calorias, dentro de 15–30% (helms2014-dieta). */
export const FAT_FRACTION = 0.25;
/** Proteína g/kg: 1,6 (morton2018-proteina); no déficit 2,2 (helms2014-dieta, jager2017-issn-proteina). */
export const PROTEIN_G_PER_KG = { perder: 2.2, manter: 1.6, ganhar: 1.6 } as const;
/**
 * Energia por kg de peso perdido: ~7700 kcal (3500 kcal por libra, citado em
 * helms2014-dieta). É um modelo estático e aproximado; por isso o app manda
 * ajustar pela evolução real do peso.
 */
export const KCAL_PER_KG = 7700;

/**
 * Proteína por refeição: 0,4 g/kg em pelo menos 4 refeições
 * (schoenfeld2018-refeicao). O app divide a meta do dia pelas refeições e
 * avisa quando cada uma fica abaixo de 0,4 g/kg.
 */
export const PROTEIN_PER_MEAL_G_PER_KG = 0.4;

/** Nomes das refeições pela quantidade do dia. REGRA DO APP. */
export const MEAL_NAMES: Record<number, string[]> = {
  3: ['Café da manhã', 'Almoço', 'Jantar'],
  4: ['Café da manhã', 'Almoço', 'Lanche', 'Jantar'],
  5: ['Café da manhã', 'Lanche da manhã', 'Almoço', 'Lanche da tarde', 'Jantar'],
  6: ['Café da manhã', 'Lanche da manhã', 'Almoço', 'Lanche da tarde', 'Jantar', 'Ceia'],
};
export const mealNames = (n: number) => MEAL_NAMES[n] ?? MEAL_NAMES[4];

/** Ajuste semanal: no máximo 250 kcal por vez. REGRA DO APP. */
export const MAX_WEEKLY_ADJUST_KCAL = 250;
/** Ajustes abaixo de 50 kcal são ignorados (ruído da balança). REGRA DO APP. */
export const MIN_WEEKLY_ADJUST_KCAL = 50;
/** Soma dos ajustes limitada a ±750 kcal da fórmula. REGRA DO APP. */
export const MAX_TOTAL_ADJUST_KCAL = 750;
/** Pesagens mínimas e período mínimo para medir o ritmo. REGRA DO APP. */
export const MIN_WEIGH_INS = 3;
export const MIN_TREND_DAYS = 14;
/** Janela das pesagens usadas no ritmo. REGRA DO APP. */
export const TREND_WINDOW_DAYS = 28;
/** Ganho: meio da faixa de 0,25–0,5% do peso por semana (iraki2019-ganho). */
export const GAIN_RATE_PER_WEEK = 0.00375;
/** Mifflin-St Jeor (frankenfield2005-tmb). */
/**
 * Água: ingestão adequada total por dia (efsa2010-agua), somando bebidas e a
 * água da comida. Vale para adultos (14 anos ou mais, sem mudar com a idade),
 * clima ameno e atividade moderada (PAL 1,6). Cerca de 20% vem da comida,
 * então a meta de beber é 80%.
 */
export const WATER_AI_ML = { masculino: 2500, feminino: 2000 } as const;
export const WATER_FROM_DRINKS = 0.8;
/** PAL em que a referência da EFSA vale (efsa2010-agua). */
export const WATER_REF_PAL = 1.6;
/** Antes do treino: 5 a 7 ml por kg, pelo menos 4 h antes (acsm2007-hidratacao). O app usa o mínimo. */
export const PREHYDRATION_ML_PER_KG = 5;

export interface MetaAgua {
  /** Meta do dia em ml. */
  ml: number;
  /** Parte da referência (já com o nível de atividade). */
  base: number;
  /** Quanto o nível de atividade somou à referência. */
  atividade: number;
  /** Quanto o treino do dia somou. */
  treino: number;
  /** A pessoa escolheu a meta à mão. */
  escolhida: boolean;
}

const de50 = (ml: number) => Math.round(ml / 50) * 50;

/**
 * Meta de água para beber no dia.
 * - Referência da EFSA pelo sexo, 80% (o resto vem da comida).
 * - Mais ativo que o moderado: cresce na proporção do PAL (PAL ÷ 1,6). REGRA
 *   DO APP, seguindo a EFSA, que liga a água à energia gasta; nunca diminui.
 * - Dia com treino: + 5 ml por kg de peso (acsm2007-hidratacao).
 * - Meta escolhida pela pessoa vale no lugar da conta (o treino continua somando).
 */
export function waterGoal(plan: Pick<DietPlan, 'sexo' | 'atividade' | 'pesoKg' | 'aguaMetaMl'>, treinouHoje = false): MetaAgua {
  const treino = treinouHoje && plan.pesoKg > 0 ? de50(plan.pesoKg * PREHYDRATION_ML_PER_KG) : 0;
  if (plan.aguaMetaMl && plan.aguaMetaMl > 0) return { ml: plan.aguaMetaMl + treino, base: plan.aguaMetaMl, atividade: 0, treino, escolhida: true };
  const referencia = WATER_AI_ML[plan.sexo ?? 'masculino'] * WATER_FROM_DRINKS;
  const fator = Math.max(1, (ACTIVITY_PAL[plan.atividade] ?? WATER_REF_PAL) / WATER_REF_PAL);
  const base = de50(referencia * fator);
  return { ml: base + treino, base, atividade: base - de50(referencia), treino, escolhida: false };
}

// ---------- diário ----------

/** As refeições padrão como lista de listas (índice = refeição). */
export function padroesDoPlano(plan: Pick<DietPlan, 'refeicoesPadrao'> | undefined | null): ItemPadrao[][] {
  return (plan?.refeicoesPadrao ?? []).map((r) => r?.itens ?? []);
}

/** O formato que vai para o Firestore: [{ itens }] (sem lista dentro de lista). */
export function paraSalvar(padroes: ItemPadrao[][]): RefeicaoPadrao[] {
  return padroes.map((itens) => ({ itens }));
}

/** Refeição dos itens que não eram de nenhuma refeição ("comi a mais"). */
export const EXTRA = -1;

/**
 * Itens que contam como comidos no dia: os das refeições marcadas e os
 * extras. Dia anotado antes das refeições marcáveis (sem concluidas) conta tudo.
 */
export function itensComidos<I extends { refeicao: number }>(dia: { itens: I[]; concluidas?: number[] }) {
  if (!dia.concluidas) return dia.itens;
  const feitas = new Set(dia.concluidas);
  return dia.itens.filter((i) => i.refeicao === EXTRA || feitas.has(i.refeicao));
}

export function basalKcal(i: Pick<DietInput, 'sexo' | 'pesoKg' | 'alturaCm' | 'idade'>) {
  const base = 10 * i.pesoKg + 6.25 * i.alturaCm - 5 * i.idade;
  return Math.round(i.sexo === 'masculino' ? base + 5 : base - 161);
}

export function computeDiet(input: DietInput): Omit<DietPlan, 'atualizadoEm'> {
  const fontes = ['frankenfield2005-tmb', 'fao2004-energia'];
  const basal = basalKcal(input);
  const gastoTotal = Math.round(basal * ACTIVITY_PAL[input.atividade]);

  let meta = gastoTotal;
  if (input.objetivo === 'perder') {
    meta = gastoTotal - (input.pesoKg * LOSS_RATE_PER_WEEK * KCAL_PER_KG) / 7;
    fontes.push('garthe2011-perda', 'helms2014-dieta');
  } else if (input.objetivo === 'ganhar') {
    meta = gastoTotal * (1 + SURPLUS_FRACTION);
    fontes.push('iraki2019-ganho');
  }
  // Ajustes semanais aprovados pelo usuário (pela evolução real do peso).
  const ajuste = Math.max(-MAX_TOTAL_ADJUST_KCAL, Math.min(MAX_TOTAL_ADJUST_KCAL, Number(input.ajusteKcal) || 0));
  meta += ajuste;
  const piso = MIN_KCAL[input.sexo];
  if (meta < piso) fontes.push('aha2013-minimo');
  meta = Math.max(Math.round(meta / 10) * 10, piso);

  const proteinaG = Math.round(input.pesoKg * PROTEIN_G_PER_KG[input.objetivo]);
  fontes.push(input.objetivo === 'perder' ? 'jager2017-issn-proteina' : 'morton2018-proteina');
  const gorduraG = Math.round((meta * FAT_FRACTION) / 9);
  if (!fontes.includes('helms2014-dieta')) fontes.push('helms2014-dieta');
  const carboG = Math.max(0, Math.round((meta - proteinaG * 4 - gorduraG * 9) / 4));

  // Estimativa de prazo só para perda: no ganho o peso inclui músculo e água,
  // e não há uma conversão kcal→kg confiável.
  let semanasEstimadas: number | null = null;
  if (input.objetivo === 'perder' && input.pesoMetaKg < input.pesoKg && !ajuste) {
    const porSemana = ((gastoTotal - meta) * 7) / KCAL_PER_KG;
    if (porSemana > 0) semanasEstimadas = Math.round((input.pesoKg - input.pesoMetaKg) / porSemana);
  } else if (input.objetivo === 'ganhar' && input.pesoMetaKg > input.pesoKg) {
    // 0,25–0,5% do peso por semana (iraki2019-ganho): usa o ponto médio.
    semanasEstimadas = Math.round((input.pesoMetaKg - input.pesoKg) / (input.pesoKg * GAIN_RATE_PER_WEEK));
  } else if (input.objetivo === 'perder' && input.pesoMetaKg < input.pesoKg) {
    // Com ajuste, o ritmo alvo continua o de LOSS_RATE_PER_WEEK.
    semanasEstimadas = Math.round((input.pesoKg - input.pesoMetaKg) / (input.pesoKg * LOSS_RATE_PER_WEEK));
  }

  const refeicoes = Math.max(1, Math.round(input.refeicoesPorDia) || 1);
  const proteinaPorRefeicaoG = Math.round(proteinaG / refeicoes);
  fontes.push('schoenfeld2018-refeicao');

  return {
    ...input,
    basalKcal: basal,
    gastoTotalKcal: gastoTotal,
    caloriasMeta: meta,
    proteinaG,
    gorduraG,
    carboG,
    semanasEstimadas,
    proteinaPorRefeicaoG,
    fontes: [...new Set(fontes)],
  };
}

/** Ritmo semanal que o objetivo pede, em kg/semana (negativo = perder). */
export function targetRateKgPerWeek(objetivo: DietInput['objetivo'], pesoKg: number) {
  if (objetivo === 'perder') return -pesoKg * LOSS_RATE_PER_WEEK;
  if (objetivo === 'ganhar') return pesoKg * GAIN_RATE_PER_WEEK;
  return 0;
}

export type WeeklyAdjustment =
  | { status: 'poucos-dados'; pesagens: number; dias: number }
  | {
      status: 'no-rumo' | 'ajustar';
      /** Ritmo real (regressão linear das pesagens), kg/semana. */
      ritmoKgSemana: number;
      alvoKgSemana: number;
      /** Quanto mudar na meta de calorias (já limitado). 0 quando no rumo. */
      ajusteKcal: number;
      /** Gasto real estimado pelo diário + peso, quando há diário suficiente. */
      gastoRealKcal: number | null;
    };

/**
 * Ajuste semanal pela evolução real (REGRA DO APP, sobre as fontes do ritmo):
 * as fórmulas erram por pessoa, então o app compara o ritmo real do peso com
 * o ritmo alvo e propõe mudar a meta. A diferença de ritmo vira calorias pela
 * equivalência de KCAL_PER_KG. Se o usuário registrou o que comeu em 5+ dos
 * dias, estima o gasto real pelo balanço (média ingerida − variação de peso)
 * e calcula a meta a partir dele, que é mais preciso.
 */
export function weeklyAdjustment(
  plan: Pick<DietPlan, 'objetivo' | 'pesoKg' | 'caloriasMeta' | 'sexo'>,
  pesagens: { data: number; pesoKg: number }[],
  consumo?: { mediaKcal: number; dias: number },
  now = Date.now(),
): WeeklyAdjustment {
  const DIA = 86400000;
  const xs = pesagens.filter((p) => p.data <= now && p.data >= now - TREND_WINDOW_DAYS * DIA).sort((a, b) => a.data - b.data);
  const dias = xs.length ? (xs[xs.length - 1].data - xs[0].data) / DIA : 0;
  if (xs.length < MIN_WEIGH_INS || dias < MIN_TREND_DAYS) return { status: 'poucos-dados', pesagens: xs.length, dias: Math.floor(dias) };

  const t = xs.map((p) => (p.data - xs[0].data) / (7 * DIA));
  const mt = t.reduce((a, v) => a + v, 0) / t.length;
  const my = xs.reduce((a, p) => a + p.pesoKg, 0) / xs.length;
  let num = 0;
  let den = 0;
  t.forEach((ti, i) => {
    num += (ti - mt) * (xs[i].pesoKg - my);
    den += (ti - mt) ** 2;
  });
  const ritmo = den ? num / den : 0;
  const alvo = targetRateKgPerWeek(plan.objetivo, plan.pesoKg);

  let gastoReal: number | null = null;
  let bruto: number;
  if (consumo && consumo.dias >= 5 && consumo.mediaKcal > 0) {
    gastoReal = Math.round(consumo.mediaKcal - (ritmo * KCAL_PER_KG) / 7);
    bruto = gastoReal + (alvo * KCAL_PER_KG) / 7 - plan.caloriasMeta;
  } else {
    bruto = -((ritmo - alvo) * KCAL_PER_KG) / 7;
  }
  let ajuste = Math.round(Math.max(-MAX_WEEKLY_ADJUST_KCAL, Math.min(MAX_WEEKLY_ADJUST_KCAL, bruto)) / 10) * 10;
  // Nunca abaixo do piso de segurança (aha2013-minimo).
  ajuste = Math.max(ajuste, MIN_KCAL[plan.sexo] - plan.caloriasMeta);
  const r = (n: number) => Math.round(n * 100) / 100;
  if (Math.abs(ajuste) < MIN_WEEKLY_ADJUST_KCAL) {
    return { status: 'no-rumo', ritmoKgSemana: r(ritmo), alvoKgSemana: r(alvo), ajusteKcal: 0, gastoRealKcal: gastoReal };
  }
  return { status: 'ajustar', ritmoKgSemana: r(ritmo), alvoKgSemana: r(alvo), ajusteKcal: ajuste, gastoRealKcal: gastoReal };
}

/** Calorias e macros de uma quantidade de alimento (valores TACO por 100 g). */
export function foodMacros(f: { kcal: number; proteinaG: number; carboG: number; gorduraG: number }, gramas: number) {
  const k = gramas / 100;
  const r1 = (n: number) => Math.round(n * 10) / 10;
  return { kcal: Math.round(f.kcal * k), proteinaG: r1(f.proteinaG * k), carboG: r1(f.carboG * k), gorduraG: r1(f.gorduraG * k) };
}

export function ageFrom(nascimento: string, now = new Date()) {
  const [y, m, d] = nascimento.split('-').map(Number);
  if (!y) return 0;
  let age = now.getFullYear() - y;
  if (now.getMonth() + 1 < m || (now.getMonth() + 1 === m && now.getDate() < d)) age--;
  return age;
}
