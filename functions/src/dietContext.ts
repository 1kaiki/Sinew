import { EXTRA, itensComidos, mealNames, padroesDoPlano, waterGoal } from './diet';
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

/** Os nomes mais frequentes, do mais comum para o menos. */
export function contar(nomes: string[]) {
  const n = new Map<string, number>();
  for (const x of nomes) n.set(x, (n.get(x) ?? 0) + 1);
  return [...n.entries()].sort((a, b) => b[1] - a[1]).map(([nome]) => nome);
}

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
  // Só conta o que foi marcado como comido e os extras (itensComidos).
  const anteriores = dias.filter((d) => d.id >= desde && d.id < hoje);
  const totais = anteriores
    .map((d) => itensComidos(d))
    .map((itens) => ({
      kcal: itens.reduce((a, i) => a + (i.kcal || 0), 0),
      prot: itens.reduce((a, i) => a + (i.proteinaG || 0), 0),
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

  // Fora das refeições ("comi a mais"): quanto pesa no dia a dia.
  const comExtra = anteriores.map((d) => d.itens.filter((i) => i.refeicao === EXTRA)).filter((xs) => xs.length);
  if (comExtra.length) {
    const kcalExtra = comExtra.map((xs) => xs.reduce((a, i) => a + (i.kcal || 0), 0));
    const comuns = contar(comExtra.flat().map((i) => i.nome)).slice(0, 5);
    linhas.push(
      `Comi a mais (fora das refeições): em ${comExtra.length} de ${DIAS_CONSUMO} dias, média ${Math.round(kcalExtra.reduce((a, k) => a + k, 0) / comExtra.length)} kcal nesses dias. Mais frequentes: ${comuns.join(', ')}.`,
    );
  }

  // Refeições padrão (o que aparece todo dia para marcar).
  const nomes = mealNames(plan.refeicoesPorDia);
  const padroes = padroesDoPlano(plan);
  if (padroes.some((p) => p.length)) {
    linhas.push('Refeições padrão:');
    nomes.forEach((nome, ri) => {
      const p = padroes[ri] ?? [];
      if (p.length) linhas.push(`- ${nome}: ${p.map((i) => `${i.nome} ${i.porcao ?? `${i.gramas} g`}`).join('; ')} (${Math.round(p.reduce((a, i) => a + i.kcal, 0))} kcal, ${Math.round(p.reduce((a, i) => a + i.proteinaG, 0))} g proteína)`);
    });
  } else {
    linhas.push('Refeições padrão: nenhuma salva.');
  }

  // Hoje até agora (o dia ainda está em andamento).
  const doDia = dias.find((d) => d.id === hoje);
  if (doDia) {
    const comidos = itensComidos(doDia);
    const kcalHoje = comidos.reduce((a, i) => a + (i.kcal || 0), 0);
    const protHoje = comidos.reduce((a, i) => a + (i.proteinaG || 0), 0);
    const marcadas = doDia.concluidas ?? [...new Set(doDia.itens.map((i) => i.refeicao).filter((r) => r !== EXTRA))];
    const pendentes = nomes.filter((_, ri) => !marcadas.includes(ri));
    const extrasHoje = doDia.itens.filter((i) => i.refeicao === EXTRA);
    linhas.push(
      `Hoje até agora: ${Math.round(kcalHoje)} de ${Math.round(plan.caloriasMeta)} kcal, ${Math.round(protHoje)} de ${Math.round(plan.proteinaG)} g de proteína. Refeições comidas: ${marcadas.map((r) => nomes[r]).filter(Boolean).join(', ') || 'nenhuma'}. Ainda não marcadas: ${pendentes.join(', ') || 'nenhuma'}.${extrasHoje.length ? ` Comi a mais: ${extrasHoje.map((i) => `${i.nome} (${Math.round(i.kcal)} kcal)`).join(', ')}.` : ''}${doDia.agua?.length ? ` Água: ${r1(doDia.agua.reduce((a, n) => a + n, 0) / 1000)} L.` : ''}`,
    );
  } else {
    linhas.push('Hoje: nada anotado ainda.');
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
