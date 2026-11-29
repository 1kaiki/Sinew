import { SEED_ROUTINES } from '@/data/seed';
import type { BodyMetric, CoachMessage, DietPlan, Profile, Routine, Session, SessionSet } from './types';
import { computeDiet } from './diet';

// Modo demonstração (EXPO_PUBLIC_DEMO=1): o app roda sem Firebase, com dados
// de exemplo gerados aqui. Serve para ver as telas e testar a interface.
// Nada é salvo em lugar nenhum.

export const DEMO = process.env.EXPO_PUBLIC_DEMO === '1';

const DIA = 86400000;
const now = Date.now();

export const demoProfile: Profile = {
  nome: 'Kaiki',
  sexo: 'masculino',
  nascimento: '2008-03-15',
  alturaCm: 178,
  pesoKg: 76.5,
  nivel: 'intermediario',
  objetivo: 'hipertrofia',
  diasPorSemana: 5,
  onboardingCompleto: true,
  criadoEm: now - 60 * DIA,
};

// Cargas de exemplo para os exercícios do seed que estão sem carga.
const CARGA: Record<string, number> = {
  'crucifixo-maquina': 70,
  'puxada-alta-aberta': 50,
  'supino-inclinado-maquina': 27.5,
  'remada-baixa-aberta': 50,
  'cadeira-extensora': 80,
  'cadeira-flexora': 50,
  'elevacao-lateral-halter': 9,
  'desenvolvimento-maquina': 40,
};

export const demoRoutines: Routine[] = SEED_ROUTINES.map((r) => ({
  ...r,
  exercicios: r.exercicios.map((e) => ({ ...e, cargaAlvoKg: e.cargaAlvoKg || CARGA[e.exerciseId] || 30 })),
}));

/** 7 semanas de treinos, com a carga subindo devagar. */
function gerarSessoes(): Session[] {
  const out: Session[] = [];
  let k = 0;
  for (let d = 48; d >= 1; d--) {
    const dia = new Date(now - d * DIA);
    if (dia.getDay() === 0 || dia.getDay() === 6) continue;
    const r = demoRoutines[k % demoRoutines.length];
    k++;
    const semana = Math.floor((48 - d) / 7);
    const inicio = new Date(dia.getFullYear(), dia.getMonth(), dia.getDate(), 18, 30).getTime();
    let t = inicio;
    const sets: SessionSet[] = [];
    for (const e of r.exercicios) {
      const total = e.seriesPrep + e.seriesValidas;
      for (let s = 0; s < total; s++) {
        const valida = s >= e.seriesPrep;
        const carga = valida ? e.cargaAlvoKg + Math.floor(semana / 3) * 2.5 : Math.round(e.cargaAlvoKg * 0.75);
        const dur = 38000 + ((s * 7) % 9) * 1000;
        sets.push({ exerciseId: e.exerciseId, nome: e.nome, grupo: e.grupo, tipo: valida ? 'valida' : 'prep', cargaKg: carga, reps: valida ? e.repsAlvo - (s % 2) : 12, inicio: t, fim: t + dur, descansoSeg: valida ? e.descansoValidaSeg : e.descansoPrepSeg });
        t += dur + (valida ? e.descansoValidaSeg : e.descansoPrepSeg) * 1000;
      }
    }
    out.push({ id: `demo-${d}`, routineId: r.id, routineNome: r.nome, inicio, fim: t, origem: k % 2 ? 'relogio' : 'celular', fcMedia: 120 + (k % 9), sets });
  }
  return out.sort((a, b) => b.inicio - a.inicio);
}

export const demoSessions = gerarSessoes();

export const demoMetrics: BodyMetric[] = [78.4, 78.1, 77.6, 77.8, 77.2, 76.9, 76.5].map((p, i, a) => ({
  id: `m${i}`,
  data: now - (a.length - 1 - i) * 7 * DIA,
  pesoKg: p,
})).reverse();

const dietaBase = computeDiet({ sexo: 'masculino', idade: 18, alturaCm: 178, pesoKg: 76.5, pesoMetaKg: 72, objetivo: 'perder', atividade: 'ativo', refeicoesPorDia: 4, restricoes: '' });
export const demoDiet: DietPlan = {
  ...dietaBase,
  atualizadoEm: now,
  cardapio: {
    refeicoes: [
      { nome: 'Café da manhã', kcal: 560, proteinaG: 30, carboG: 70, gorduraG: 17, itens: [
        { tacoId: 1, nome: 'Ovo de galinha cozido', gramas: 150, kcal: 219, proteinaG: 20, carboG: 1, gorduraG: 14 },
        { tacoId: 2, nome: 'Pão francês', gramas: 100, kcal: 300, proteinaG: 8, carboG: 59, gorduraG: 3 },
      ] },
      { nome: 'Almoço', kcal: 760, proteinaG: 55, carboG: 90, gorduraG: 18, itens: [
        { tacoId: 3, nome: 'Frango, peito, grelhado', gramas: 150, kcal: 239, proteinaG: 48, carboG: 0, gorduraG: 4 },
        { tacoId: 4, nome: 'Arroz tipo 1, cozido', gramas: 200, kcal: 256, proteinaG: 5, carboG: 56, gorduraG: 0 },
        { tacoId: 5, nome: 'Feijão carioca, cozido', gramas: 150, kcal: 114, proteinaG: 7, carboG: 20, gorduraG: 1 },
      ] },
      { nome: 'Lanche', kcal: 470, proteinaG: 33, carboG: 60, gorduraG: 10, itens: [
        { tacoId: 6, nome: 'Iogurte natural', gramas: 200, kcal: 102, proteinaG: 8, carboG: 4, gorduraG: 6 },
        { tacoId: 7, nome: 'Aveia, flocos', gramas: 60, kcal: 237, proteinaG: 8, carboG: 40, gorduraG: 5 },
      ] },
      { nome: 'Jantar', kcal: 780, proteinaG: 50, carboG: 95, gorduraG: 22, itens: [
        { tacoId: 8, nome: 'Carne, patinho, moído, cozido', gramas: 150, kcal: 330, proteinaG: 45, carboG: 0, gorduraG: 15 },
        { tacoId: 9, nome: 'Batata-doce cozida', gramas: 250, kcal: 193, proteinaG: 2, carboG: 46, gorduraG: 0 },
      ] },
    ],
    totais: { kcal: dietaBase.caloriasMeta, proteinaG: dietaBase.proteinaG, carboG: dietaBase.carboG, gorduraG: dietaBase.gorduraG },
    desvioKcalPct: 0,
    fontes: ['taco2011'],
  },
};

export const demoCoach: CoachMessage[] = [
  { id: 'c1', papel: 'usuario', texto: 'Quero desenvolver mais meu ombro', criadoEm: now - 3600000 },
  {
    id: 'c2',
    papel: 'coach',
    texto: 'Teu ombro só aparece no BTO e no Upper, com 2 séries válidas em cada. Dá pra mais que dobrar sem criar treino novo:',
    fontes: ['schoenfeld2017-volume', 'bazvalle2022-volume'],
    semEvidencia: false,
    proposta: {
      routineId: 'bto',
      routineNome: 'BTO',
      adicionar: [
        { exerciseId: 'elevacao-lateral-polia', nome: 'Elevação lateral polia', grupo: 'ombro-lateral', seriesPrep: 1, seriesValidas: 3, descansoPrepSeg: 60, descansoValidaSeg: 120, cargaAlvoKg: 5, repsAlvo: 12 },
        { exerciseId: 'crucifixo-inverso', nome: 'Crucifixo inverso máquina', grupo: 'ombro-posterior', seriesPrep: 1, seriesValidas: 2, descansoPrepSeg: 60, descansoValidaSeg: 120, cargaAlvoKg: 30, repsAlvo: 12 },
      ],
      removerExerciseIds: [],
      motivo: 'Ombro vai de 4 para 10 séries válidas por semana, o mínimo da faixa recomendada.',
      fontes: ['schoenfeld2017-volume'],
    },
    propostaStatus: 'pendente',
    criadoEm: now - 3500000,
  },
];
