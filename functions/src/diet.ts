// Cópia de mobile/src/lib/diet.ts — mantenha as duas iguais.
import type { ActivityLevel, DietInput, DietPlan } from './types';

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

/** Mifflin-St Jeor (frankenfield2005-tmb). */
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
  if (input.objetivo === 'perder' && input.pesoMetaKg < input.pesoKg) {
    const porSemana = ((gastoTotal - meta) * 7) / KCAL_PER_KG;
    if (porSemana > 0) semanasEstimadas = Math.round((input.pesoKg - input.pesoMetaKg) / porSemana);
  } else if (input.objetivo === 'ganhar' && input.pesoMetaKg > input.pesoKg) {
    // 0,25–0,5% do peso por semana (iraki2019-ganho): usa o ponto médio.
    semanasEstimadas = Math.round((input.pesoMetaKg - input.pesoKg) / (input.pesoKg * 0.00375));
  }

  return {
    ...input,
    basalKcal: basal,
    gastoTotalKcal: gastoTotal,
    caloriasMeta: meta,
    proteinaG,
    gorduraG,
    carboG,
    semanasEstimadas,
    fontes: [...new Set(fontes)],
  };
}

export function ageFrom(nascimento: string, now = new Date()) {
  const [y, m, d] = nascimento.split('-').map(Number);
  if (!y) return 0;
  let age = now.getFullYear() - y;
  if (now.getMonth() + 1 < m || (now.getMonth() + 1 === m && now.getDate() < d)) age--;
  return age;
}
