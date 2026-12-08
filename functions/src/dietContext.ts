import { waterGoal } from './diet';
import type { BodyMetric, DietPlan, FoodLogDay } from './types';

// Resumo da dieta para o contexto do coach: a meta calculada na tela de Dieta
// (fórmulas de diet.ts), o que a pessoa registrou nos últimos 14 dias e o
// peso. Só números dos dados do usuário; a IA não muda a meta (o ajuste
// semanal é aprovado pela pessoa na tela de Dieta).

const DIA = 86400000;
export const DIAS_CONSUMO = 14;
/** Dias com menos da metade da meta parecem registro incompleto e ficam fora da média. REGRA DO APP. */
const MINIMO_DIA_REGISTRADO = 0.5;

const r1 = (n: number) => Math.round(n * 10) / 10;

/** Dia do diário (AAAA-MM-DD) no horário de Brasília, como o app grava. O servidor roda em UTC. */
export function diaId(ts: number) {
  const d = new Date(ts - 3 * 3600000);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())}`;
}

export function resumoDieta(plan: DietPlan | undefined, dias: FoodLogDay[], pesagens: BodyMetric[], agora = Date.now()) {
  if (!plan) return 'Sem plano de dieta calculado (a pessoa ainda não preencheu a tela de Dieta).';

  const pesoBase = plan.pesoKg || 1;
  const linhas = [
    `Meta (fórmula do app): ${Math.round(plan.caloriasMeta)} kcal/dia, proteína ${Math.round(plan.proteinaG)} g (${r1(plan.proteinaG / pesoBase)} g/kg), carboidrato ${Math.round(plan.carboG)} g, gordura ${Math.round(plan.gorduraG)} g.`,
    `Objetivo ${plan.objetivo}, peso ${r1(plan.pesoKg)} kg, meta ${r1(plan.pesoMetaKg)} kg, ${plan.refeicoesPorDia} refeições (proteína por refeição ${Math.round(plan.proteinaPorRefeicaoG)} g)${plan.semanasEstimadas ? `, cerca de ${plan.semanasEstimadas} semanas até a meta` : ''}.`,
  ];
  if (plan.ajusteKcal) linhas.push(`Ajuste semanal aprovado pela pessoa: ${plan.ajusteKcal > 0 ? '+' : ''}${Math.round(plan.ajusteKcal)} kcal sobre a fórmula.`);

  // Consumo: dias anteriores a hoje (hoje ainda está em andamento).
  const hoje = diaId(agora);
  const desde = diaId(agora - DIAS_CONSUMO * DIA);
  const totais = dias
    .filter((d) => d.id >= desde && d.id < hoje)
    .map((d) => ({
      kcal: d.itens.reduce((a, i) => a + (i.kcal || 0), 0),
      prot: d.itens.reduce((a, i) => a + (i.proteinaG || 0), 0),
    }))
    .filter((t) => t.kcal >= plan.caloriasMeta * MINIMO_DIA_REGISTRADO);
  if (totais.length) {
    const media = (k: 'kcal' | 'prot') => totais.reduce((a, t) => a + t[k], 0) / totais.length;
    const kcal = media('kcal');
    const prot = media('prot');
    const bateuProt = totais.filter((t) => t.prot >= plan.proteinaG * 0.9).length;
    linhas.push(
      `Consumo registrado (${totais.length} de ${DIAS_CONSUMO} dias com registro completo): média ${Math.round(kcal)} kcal/dia (${Math.round((kcal / plan.caloriasMeta) * 100)}% da meta), proteína ${Math.round(prot)} g/dia (${r1(prot / pesoBase)} g/kg). Proteína perto da meta (90% ou mais) em ${bateuProt} desses dias.`,
    );
  } else {
    linhas.push(`Consumo: nenhum dia com registro completo nos últimos ${DIAS_CONSUMO} dias.`);
  }

  // Água: dias anteriores a hoje com algum registro (meta de beber pela efsa2010-agua).
  const meta = waterGoal(plan);
  const metaAgua = meta.ml;
  const extraTreino = waterGoal(plan, true).treino;
  const diasAgua = dias
    .filter((d) => d.id >= desde && d.id < hoje && d.agua?.length)
    .map((d) => (d.agua ?? []).reduce((a, n) => a + n, 0));
  if (diasAgua.length) {
    const mediaAgua = diasAgua.reduce((a, n) => a + n, 0) / diasAgua.length;
    const bateu = diasAgua.filter((ml) => ml >= metaAgua).length;
    linhas.push(`Água registrada (${diasAgua.length} de ${DIAS_CONSUMO} dias): média ${r1(mediaAgua / 1000)} L/dia, meta de beber ${r1(metaAgua / 1000)} L (+${extraTreino} ml em dia de treino). Bateu a meta em ${bateu} desses dias.`);
  } else {
    linhas.push(`Água: nenhum registro nos últimos ${DIAS_CONSUMO} dias (meta de beber ${r1(metaAgua / 1000)} L/dia).`);
  }

  const pesos = pesagens.filter((p) => p.data >= agora - 30 * DIA && p.data <= agora).sort((a, b) => a.data - b.data);
  if (pesos.length >= 2) {
    const a = pesos[0];
    const b = pesos[pesos.length - 1];
    const semanas = (b.data - a.data) / (7 * DIA);
    const porSemana = semanas > 0 ? (b.pesoKg - a.pesoKg) / semanas : 0;
    linhas.push(`Peso nos últimos 30 dias: ${r1(a.pesoKg)} → ${r1(b.pesoKg)} kg em ${pesos.length} pesagens (${porSemana >= 0 ? '+' : ''}${r1(porSemana)} kg/semana).`);
  } else if (pesos.length === 1) {
    linhas.push(`Peso: uma pesagem nos últimos 30 dias (${r1(pesos[0].pesoKg)} kg).`);
  } else {
    linhas.push('Peso: sem pesagens nos últimos 30 dias.');
  }
  return linhas.join('\n');
}
