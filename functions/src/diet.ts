// Cópia de mobile/src/lib/diet.ts — mantenha as duas iguais.
import type { ActivityLevel, DietInput, DietPlan } from './types';

// Calorias e macros saem de fórmulas fixas, nunca da IA. A IA só sugere
// refeições dentro dessas metas (functions/src/diet.ts).

const ACTIVITY_FACTOR: Record<ActivityLevel, number> = {
  sedentario: 1.2,
  leve: 1.375,
  moderado: 1.55,
  alto: 1.725,
};

export const ACTIVITY_LABEL: Record<ActivityLevel, string> = {
  sedentario: 'Sedentário (fora a academia)',
  leve: 'Leve (anda um pouco no dia)',
  moderado: 'Moderado (trabalho em pé ou ativo)',
  alto: 'Alto (trabalho físico pesado)',
};

/** Limite de segurança: nunca abaixo disso, seja qual for a meta. */
export const MIN_KCAL = { masculino: 1500, feminino: 1200 } as const;

/** Mifflin-St Jeor. */
export function basalKcal(i: Pick<DietInput, 'sexo' | 'pesoKg' | 'alturaCm' | 'idade'>) {
  const base = 10 * i.pesoKg + 6.25 * i.alturaCm - 5 * i.idade;
  return Math.round(i.sexo === 'masculino' ? base + 5 : base - 161);
}

export function computeDiet(input: DietInput): Omit<DietPlan, 'atualizadoEm'> {
  const basal = basalKcal(input);
  const gastoTotal = Math.round(basal * ACTIVITY_FACTOR[input.atividade]);

  // Perder: até ~0,75% do peso por semana (7700 kcal ≈ 1 kg de gordura).
  // Ganhar: superávit moderado de ~10%.
  let meta = gastoTotal;
  if (input.objetivo === 'perder') {
    const deficitMax = (input.pesoKg * 0.0075 * 7700) / 7;
    meta = gastoTotal - Math.min(deficitMax, gastoTotal * 0.25);
  } else if (input.objetivo === 'ganhar') {
    meta = gastoTotal * 1.1;
  }
  meta = Math.max(Math.round(meta / 10) * 10, MIN_KCAL[input.sexo]);

  // Proteína primeiro (2 g/kg perdendo, 1,8 g/kg nos outros casos),
  // gordura em ~0,8 g/kg e o restante em carboidrato.
  const proteinaG = Math.round(input.pesoKg * (input.objetivo === 'perder' ? 2 : 1.8));
  const gorduraG = Math.round(input.pesoKg * 0.8);
  const carboG = Math.max(0, Math.round((meta - proteinaG * 4 - gorduraG * 9) / 4));

  const diferencaDiaria = meta - gastoTotal;
  const kgParaMeta = input.pesoMetaKg - input.pesoKg;
  const semanasEstimadas =
    diferencaDiaria !== 0 && Math.sign(diferencaDiaria) === Math.sign(kgParaMeta)
      ? Math.round(Math.abs((kgParaMeta * 7700) / (diferencaDiaria * 7)))
      : null;

  return {
    ...input,
    basalKcal: basal,
    gastoTotalKcal: gastoTotal,
    caloriasMeta: meta,
    proteinaG,
    gorduraG,
    carboG,
    semanasEstimadas,
  };
}

export function ageFrom(nascimento: string, now = new Date()) {
  const [y, m, d] = nascimento.split('-').map(Number);
  if (!y) return 0;
  let age = now.getFullYear() - y;
  if (now.getMonth() + 1 < m || (now.getMonth() + 1 === m && now.getDate() < d)) age--;
  return age;
}
