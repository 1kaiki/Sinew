import { SEED_ROUTINES } from '@/data/seed';
import type { BodyMetric, CoachMessage, DietPlan, FoodLogItem, Profile, Routine, Session, SessionSet } from './types';
import { findFood } from '@/data/taco';
import { computeDiet, foodMacros } from './diet';

// Modo demonstração (EXPO_PUBLIC_DEMO=1): o app roda sem Firebase, com dados
// de exemplo gerados aqui. Serve para ver as telas e testar a interface.
// Nada é salvo em lugar nenhum.

export const DEMO = process.env.EXPO_PUBLIC_DEMO === '1';

const DIA = 86400000;
const now = Date.now();

export const demoProfile: Profile = {
  nome: 'Carlos',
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
        sets.push({ exerciseId: e.exerciseId, nome: e.nome, grupo: e.grupo, tipo: valida ? 'valida' : 'prep', cargaKg: carga, reps: valida ? e.repsAlvo - (s % 2) : 12, inicio: t, fim: t + dur, descansoSeg: valida ? e.descansoValidaSeg : e.descansoPrepSeg, metaKg: valida ? e.cargaAlvoKg : Math.round(e.cargaAlvoKg * 0.75), metaReps: valida ? e.repsAlvo : 12 });
        t += dur + (valida ? e.descansoValidaSeg : e.descansoPrepSeg) * 1000;
      }
    }
    out.push({ id: `demo-${d}`, routineId: r.id, routineNome: r.nome, inicio, fim: t, origem: k % 2 ? 'relogio' : 'celular', fcMedia: 120 + (k % 9), sets });
  }
  return out.sort((a, b) => b.inicio - a.inicio);
}

export const demoSessions = gerarSessoes();

// Pesagens 3 vezes por semana, caindo ~0,3 kg/semana (abaixo do alvo de 0,7%).
export const demoMetrics: BodyMetric[] = Array.from({ length: 18 }, (_, i) => {
  const dias = 40 - i * 2.3;
  return { id: `m${i}`, data: now - Math.round(dias) * DIA, pesoKg: Math.round((78.3 - (40 - dias) * 0.043 + ((i * 7) % 5) * 0.08) * 10) / 10 };
}).reverse();

const dietaBase = computeDiet({ sexo: 'masculino', idade: 18, alturaCm: 178, pesoKg: 76.5, pesoMetaKg: 72, objetivo: 'perder', atividade: 'ativo', refeicoesPorDia: 4, restricoes: '' });
const dItem = (tacoId: number, gramas: number) => {
  const f = findFood(tacoId)!;
  return { tacoId, nome: f.nome, gramas, ...foodMacros(f, gramas) };
};
const soma = (xs: ReturnType<typeof dItem>[]) => ({
  kcal: xs.reduce((a, x) => a + x.kcal, 0),
  proteinaG: Math.round(xs.reduce((a, x) => a + x.proteinaG, 0) * 10) / 10,
  carboG: Math.round(xs.reduce((a, x) => a + x.carboG, 0) * 10) / 10,
  gorduraG: Math.round(xs.reduce((a, x) => a + x.gorduraG, 0) * 10) / 10,
});
const refeicao = (nome: string, itens: ReturnType<typeof dItem>[]) => ({ nome, itens, ...soma(itens) });
const refeicoesDemo = [
  refeicao('Café da manhã', [dItem(488, 150), dItem(53, 100), dItem(182, 100)]),
  refeicao('Almoço', [dItem(410, 160), dItem(3, 220), dItem(561, 150)]),
  refeicao('Lanche', [dItem(448, 200), dItem(7, 50), dItem(182, 90)]),
  refeicao('Jantar', [dItem(377, 150), dItem(88, 250), dItem(3, 120)]),
];
export const demoDiet: DietPlan = {
  ...dietaBase,
  atualizadoEm: now - 30 * DIA,
  cardapio: {
    refeicoes: refeicoesDemo,
    totais: soma(refeicoesDemo.flatMap((r) => r.itens)),
    desvioKcalPct: 0,
    fontes: ['taco2011', 'schoenfeld2018-refeicao'],
  },
  // As refeições do cardápio viraram o padrão de todo dia.
  refeicoesPadrao: refeicoesDemo.map((r) => ({ itens: r.itens })),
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

// ---------- armazenamento em memória do modo demonstração ----------

type Doc = { id: string } & Record<string, unknown>;

function diaISO(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Diário de exemplo: os últimos 10 dias seguindo o cardápio, hoje só o café. */
function diarioExemplo(): Doc[] {
  const refeicoes = demoDiet.cardapio!.refeicoes;
  return Array.from({ length: 10 }, (_, i) => {
    const d = new Date(now - i * DIA);
    // Hoje: café marcado como comido e um extra; os outros dias, tudo comido.
    const usadas = i === 0 ? refeicoes.slice(0, 1) : refeicoes;
    const extra = i === 0 ? [{ tacoId: 1100, nome: 'Chocolate, ao leite', gramas: 25, kcal: 135, proteinaG: 1.8, carboG: 15, gorduraG: 7.5, refeicao: -1 }] : [];
    return {
      id: diaISO(d),
      itens: [...usadas.flatMap((r, ri) => r.itens.map((it) => ({ ...it, refeicao: ri }))), ...extra],
      concluidas: usadas.map((_, ri) => ri),
    };
  });
}

const colecoes: Record<string, Doc[]> = {
  routines: demoRoutines as unknown as Doc[],
  sessions: demoSessions as unknown as Doc[],
  bodyMetrics: demoMetrics as unknown as Doc[],
  coachMessages: demoCoach as unknown as Doc[],
  devices: [{ id: 'demo', pareadoEm: now - DIA * 20, ultimoSync: now - 300000 }],
  stats: [],
  exercises: [],
  divisions: [],
  foodLog: diarioExemplo(),
};
let dietaAtual: DietPlan | null = demoDiet;
let perfilAtual: Profile = demoProfile;
const ouvintes = new Set<() => void>();
const avisar = () => ouvintes.forEach((f) => f());

export const demoStore = {
  list(name: string, order: { field: string; dir: 'asc' | 'desc' }, max: number) {
    const xs = [...(colecoes[name] ?? [])];
    const campo = order.field === '__name__' ? 'id' : order.field;
    xs.sort((a, b) => {
      const va = a[campo] as number | string;
      const vb = b[campo] as number | string;
      const c = va < vb ? -1 : va > vb ? 1 : 0;
      return order.dir === 'asc' ? c : -c;
    });
    return xs.slice(0, max);
  },
  put(name: string, d: object) {
    const doc = d as Doc;
    const xs = colecoes[name] ?? (colecoes[name] = []);
    const i = xs.findIndex((x) => x.id === doc.id);
    if (i >= 0) xs[i] = doc;
    else xs.push(doc);
    avisar();
  },
  remove(name: string, id: string) {
    colecoes[name] = (colecoes[name] ?? []).filter((x) => x.id !== id);
    avisar();
  },
  clear(name: string) {
    colecoes[name] = [];
    avisar();
  },
  diet: () => dietaAtual,
  setDiet(p: DietPlan | null) {
    dietaAtual = p;
    avisar();
  },
  profile: () => perfilAtual,
  setProfile(p: Profile) {
    perfilAtual = p;
    avisar();
  },
  /** Documento de uma coleção pelo id (cópia rasa), ou undefined. */
  doc: (name: string, id: string) => {
    const d = colecoes[name]?.find((x) => x.id === id);
    return d ? { ...d } : undefined;
  },
  foodLog: (dia: string) => ((colecoes.foodLog.find((x) => x.id === dia)?.itens as FoodLogItem[]) ?? []),
  subscribe(f: () => void) {
    ouvintes.add(f);
    return () => {
      ouvintes.delete(f);
    };
  },
};
