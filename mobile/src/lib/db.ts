import {
  collection,
  deleteField,
  deleteDoc,
  doc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  updateDoc,
  writeBatch,
  type DocumentData,
} from 'firebase/firestore';
import { useEffect, useState } from 'react';

import { demoStore, DEMO } from './demo';
import { db } from './firebase';
import { gravarCache, lerCache } from './offline';
import type { Division } from './templates';
import type {
  BodyMetric,
  CoachMessage,
  DietPlan,
  Exercise,
  FoodLogDay,
  FoodLogItem,
  Profile,
  Routine,
  Session,
  WeeklyStats,
} from './types';

// Tudo do usuário fica em users/{uid}/... As regras do Firestore só deixam
// o próprio dono ler e escrever, então cada conta é isolada.
// As escritas não esperam o servidor confirmar para a tela seguir: o
// Firestore mostra a mudança na hora e envia quando houver conexão.
// No modo demonstração (lib/demo.ts) tudo fica só na memória.

const userDoc = (uid: string) => doc(db, 'users', uid);
const sub = (uid: string, name: string) => collection(db, 'users', uid, name);
// Firestore não aceita undefined em nenhum nível (nem dentro da lista de
// exercícios de um treino, ex.: observação apagada). Tira de tudo.
function limparUndefined(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(limparUndefined);
  if (v && typeof v === 'object' && Object.getPrototypeOf(v) === Object.prototype) {
    const out: Record<string, unknown> = {};
    for (const [k, x] of Object.entries(v)) if (x !== undefined) out[k] = limparUndefined(x);
    return out;
  }
  return v;
}
const sem = <T extends object>(o: T) => limparUndefined(o) as T;

export async function saveProfile(uid: string, profile: Profile) {
  if (DEMO) return demoStore.setProfile(profile);
  await setDoc(userDoc(uid), sem(profile), { merge: true });
}

/** Troca ou remove (null) a foto de perfil. */
export async function saveProfilePhoto(uid: string, foto: string | null) {
  if (DEMO) {
    const { foto: _antiga, ...resto } = demoStore.profile();
    return demoStore.setProfile(foto ? { ...resto, foto } : resto);
  }
  await updateDoc(userDoc(uid), { foto: foto ?? deleteField() });
}

// ---------- treinos ----------

export async function saveRoutine(uid: string, routine: Routine) {
  if (DEMO) return demoStore.put('routines', routine);
  const { id, ...data } = routine;
  await setDoc(doc(sub(uid, 'routines'), id), sem({ ...data, atualizadoEm: Date.now() }));
}

/** Grava vários treinos de uma vez (montar treino); `apagar` remove os antigos. */
export async function saveRoutines(uid: string, routines: Routine[], apagar: string[] = []) {
  if (DEMO) {
    apagar.forEach((id) => demoStore.remove('routines', id));
    routines.forEach((r) => demoStore.put('routines', r));
    return;
  }
  const batch = writeBatch(db);
  for (const id of apagar) batch.delete(doc(sub(uid, 'routines'), id));
  for (const r of routines) {
    const { id, ...data } = r;
    batch.set(doc(sub(uid, 'routines'), id), sem({ ...data, atualizadoEm: Date.now() }));
  }
  await batch.commit();
}

export async function deleteRoutine(uid: string, id: string) {
  if (DEMO) return demoStore.remove('routines', id);
  await deleteDoc(doc(sub(uid, 'routines'), id));
}

/** Exercícios criados pelo usuário: users/{uid}/exercises. */
export async function saveCustomExercise(uid: string, ex: Exercise) {
  if (DEMO) return demoStore.put('exercises', ex);
  const { id, ...data } = ex;
  await setDoc(doc(sub(uid, 'exercises'), id), sem({ ...data, criadoEm: Date.now() }));
}

export async function deleteCustomExercise(uid: string, id: string) {
  if (DEMO) return demoStore.remove('exercises', id);
  await deleteDoc(doc(sub(uid, 'exercises'), id));
}

/** Divisões criadas pelo usuário para reusar no Montar meu treino. */
export async function saveDivision(uid: string, d: Division) {
  if (DEMO) return demoStore.put('divisions', d);
  const { id, ...data } = d;
  await setDoc(doc(sub(uid, 'divisions'), id), sem(data));
}

export async function deleteDivision(uid: string, id: string) {
  if (DEMO) return demoStore.remove('divisions', id);
  await deleteDoc(doc(sub(uid, 'divisions'), id));
}

// ---------- sessões e medidas ----------

/**
 * Salva a sessão sem esperar o servidor: o id sai na hora e a tela segue,
 * mesmo sem sinal na academia. `gravado` resolve quando o Firestore confirma.
 */
export function saveSession(uid: string, session: Omit<Session, 'id'>) {
  if (DEMO) {
    const id = `demo-${Date.now()}`;
    demoStore.put('sessions', { id, ...session });
    return { id, gravado: Promise.resolve() };
  }
  const ref = doc(sub(uid, 'sessions'));
  const gravado = setDoc(ref, session);
  return { id: ref.id, gravado };
}

export async function deleteSession(uid: string, id: string) {
  if (DEMO) return demoStore.remove('sessions', id);
  await deleteDoc(doc(sub(uid, 'sessions'), id));
}

export async function addBodyMetric(uid: string, metric: Omit<BodyMetric, 'id'>) {
  const ref = DEMO ? null : doc(sub(uid, 'bodyMetrics'));
  if (DEMO) return demoStore.put('bodyMetrics', { id: `m${Date.now()}`, ...metric });
  await setDoc(ref!, sem(metric));
}

export async function deleteBodyMetric(uid: string, id: string) {
  if (DEMO) return demoStore.remove('bodyMetrics', id);
  await deleteDoc(doc(sub(uid, 'bodyMetrics'), id));
}

// ---------- dieta ----------

export async function saveDietPlan(uid: string, plan: DietPlan) {
  if (DEMO) return demoStore.setDiet(plan);
  await setDoc(doc(db, 'users', uid, 'diet', 'current'), sem(plan));
}

export async function deleteDietPlan(uid: string) {
  if (DEMO) return demoStore.setDiet(null);
  await deleteDoc(doc(db, 'users', uid, 'diet', 'current'));
}

/** Diário do dia (id = AAAA-MM-DD). Grava a lista inteira de itens. */
// O dia do diário guarda os alimentos (itens) e a água (agua). Cada gravação
// usa merge para mexer só no próprio campo.
export async function saveFoodLog(uid: string, dia: string, itens: FoodLogItem[], concluidas: number[]) {
  if (DEMO) return demoStore.put('foodLog', { ...demoStore.doc('foodLog', dia), id: dia, itens, concluidas });
  await setDoc(doc(sub(uid, 'foodLog'), dia), { itens: itens.map(sem), concluidas }, { merge: true });
}

/** Grava a água do dia: um número por registro, em ml. */
export async function saveAgua(uid: string, dia: string, agua: number[]) {
  if (DEMO) return demoStore.put('foodLog', { itens: [], ...demoStore.doc('foodLog', dia), id: dia, agua });
  await setDoc(doc(sub(uid, 'foodLog'), dia), { agua }, { merge: true });
}

// ---------- coach ----------

/** Apaga a conversa com o coach (as regras deixam o dono apagar, não escrever). */
export async function clearCoach(uid: string) {
  if (DEMO) return demoStore.clear('coachMessages');
  const snap = await getDocs(sub(uid, 'coachMessages'));
  for (let i = 0; i < snap.docs.length; i += 400) {
    const batch = writeBatch(db);
    snap.docs.slice(i, i + 400).forEach((d) => batch.delete(d.ref));
    await batch.commit();
  }
}

// ---------- leitura ----------

export async function getLatestSessions(uid: string, n = 20): Promise<Session[]> {
  const snap = await getDocs(query(sub(uid, 'sessions'), orderBy('inicio', 'desc'), limit(n)));
  return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Session, 'id'>) }));
}

/** Escuta uma coleção em tempo real e devolve a lista com id. */
function useCollection<T>(
  uid: string | undefined,
  name: string,
  order: { field: string; dir: 'asc' | 'desc' },
  max = 100,
) {
  const [items, setItems] = useState<T[]>(DEMO ? (demoStore.list(name, order, max) as T[]) : []);
  const [loading, setLoading] = useState(!DEMO);
  useEffect(() => {
    if (!uid) return;
    if (DEMO) return demoStore.subscribe(() => setItems(demoStore.list(name, order, max) as T[]));
    // Sem sinal, o Firestore do celular começa vazio (só guarda em memória).
    // Até chegar a primeira resposta do servidor, a lista é a cópia salva no
    // aparelho (lib/offline.ts) com as mudanças feitas agora por cima.
    const nomeCache = `${name}:${order.field}:${order.dir}:${max}`;
    let vivo = true;
    let doServidor = false;
    let base = new Map<string, T>();
    let ultimoLocal: T[] | null = null;
    const ordenar = (lista: T[]) => {
      const campo = (x: T) => (order.field === '__name__' ? (x as { id: string }).id : (x as Record<string, unknown>)[order.field]) as string | number;
      const sinal = order.dir === 'asc' ? 1 : -1;
      return [...lista].sort((a, b) => (campo(a) > campo(b) ? sinal : campo(a) < campo(b) ? -sinal : 0)).slice(0, max);
    };
    const mostrarComBase = (local: T[]) => {
      const m = new Map(base);
      for (const x of local) m.set((x as { id: string }).id, x);
      setItems(ordenar([...m.values()]));
    };
    lerCache<T[]>(uid, nomeCache).then((cache) => {
      if (!vivo || doServidor || !cache) return;
      base = new Map(cache.map((x) => [(x as { id: string }).id, x]));
      mostrarComBase(ultimoLocal ?? []);
      setLoading(false);
    });
    const q = query(sub(uid, name), orderBy(order.field, order.dir), limit(max));
    const parar = onSnapshot(q, (snap) => {
      const lista = snap.docs.map((d) => ({ id: d.id, ...(d.data() as DocumentData) }) as T);
      if (!snap.metadata.fromCache) {
        doServidor = true;
        setItems(lista);
        void gravarCache(uid, nomeCache, lista);
      } else if (doServidor) {
        setItems(lista);
      } else {
        // Ainda sem servidor: o que foi apagado agora sai da cópia também.
        for (const ch of snap.docChanges()) if (ch.type === 'removed') base.delete(ch.doc.id);
        ultimoLocal = lista;
        mostrarComBase(lista);
      }
      setLoading(false);
    });
    return () => {
      vivo = false;
      parar();
    };
    // `order` é sempre um literal estável por chamada; dependemos dos campos.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uid, name, order.field, order.dir, max]);
  return { items, loading };
}

export const useRoutines = (uid?: string) => useCollection<Routine>(uid, 'routines', { field: 'ordem', dir: 'asc' });
export const useSessions = (uid?: string, max = 60) =>
  useCollection<Session>(uid, 'sessions', { field: 'inicio', dir: 'desc' }, max);
export const useBodyMetrics = (uid?: string) =>
  useCollection<BodyMetric>(uid, 'bodyMetrics', { field: 'data', dir: 'desc' });
export const useWeeklyStats = (uid?: string) =>
  useCollection<WeeklyStats & { id: string }>(uid, 'stats', { field: 'semana', dir: 'desc' }, 12);
export const useCoachMessages = (uid?: string) =>
  useCollection<CoachMessage>(uid, 'coachMessages', { field: 'criadoEm', dir: 'asc' }, 200);
export const useDivisions = (uid?: string) => useCollection<Division>(uid, 'divisions', { field: 'criadoEm', dir: 'desc' }, 30);
export const useCustomExercises = (uid?: string) =>
  useCollection<Exercise>(uid, 'exercises', { field: 'nome', dir: 'asc' }, 200);
/** Últimos dias do diário (para a média de consumo do ajuste semanal). */
export const useFoodLogs = (uid?: string, dias = 14) =>
  useCollection<FoodLogDay>(uid, 'foodLog', { field: '__name__', dir: 'desc' }, dias);

/** Relógios pareados. Escritos só pelo backend (functions/src/watch.ts). */
export interface Device {
  id: string;
  pareadoEm: number;
  ultimoSync: number | null;
}
export const useDevices = (uid?: string) => useCollection<Device>(uid, 'devices', { field: 'pareadoEm', dir: 'desc' }, 5);

/**
 * Escuta um documento em tempo real. Sem sinal e sem resposta do servidor
 * ainda, usa a cópia salva no aparelho (lib/offline.ts).
 */
function useDocComCache<T>(uid: string | undefined, nomeCache: string, caminho: () => ReturnType<typeof doc>, ler: (d: DocumentData) => T) {
  const [valor, setValor] = useState<T | null>(null);
  useEffect(() => {
    if (!uid) return;
    // Trocou o documento (ex.: outro dia do diário): não mostra o anterior.
    setValor(null);
    let vivo = true;
    let recebeu = false;
    lerCache<T>(uid, nomeCache).then((c) => {
      if (vivo && !recebeu && c) setValor(c);
    });
    const parar = onSnapshot(caminho(), (s) => {
      // Vazio vindo só da memória (sem sinal) não apaga a cópia conhecida.
      if (s.metadata.fromCache && !s.exists() && !recebeu) return;
      recebeu = true;
      const v = s.exists() ? ler(s.data()) : null;
      setValor(v);
      if (!s.metadata.fromCache) void gravarCache(uid, nomeCache, v);
    });
    return () => {
      vivo = false;
      parar();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uid, nomeCache]);
  return valor;
}

export function useDietPlan(uid?: string) {
  const [demo, setDemo] = useState<DietPlan | null>(DEMO ? demoStore.diet() : null);
  useEffect(() => {
    if (DEMO) return demoStore.subscribe(() => setDemo(demoStore.diet()));
  }, []);
  const real = useDocComCache<DietPlan>(DEMO ? undefined : uid, 'diet', () => doc(db, 'users', uid!, 'diet', 'current'), (d) => d as DietPlan);
  return DEMO ? demo : real;
}

/** Diário de um dia, em tempo real. */
/** O dia do diário: itens e refeições marcadas (undefined = dia anotado antes, conta tudo). */
export interface DiaDieta {
  itens: FoodLogItem[];
  concluidas?: number[];
}

export function useFoodLog(uid: string | undefined, dia: string): DiaDieta {
  const ler = (): DiaDieta => {
    const d = demoStore.doc('foodLog', dia) as Partial<DiaDieta> | undefined;
    return { itens: d?.itens ?? [], concluidas: d?.concluidas ?? (d?.itens?.length ? undefined : []) };
  };
  const [demo, setDemo] = useState<DiaDieta>(DEMO ? ler() : { itens: [], concluidas: [] });
  useEffect(() => {
    if (!DEMO) return;
    setDemo(ler());
    return demoStore.subscribe(() => setDemo(ler()));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dia]);
  // Com a cópia local, anotar um alimento sem sinal não apaga o que já estava
  // anotado no dia (saveFoodLog grava a lista inteira).
  const real = useDocComCache<DiaDieta>(
    DEMO ? undefined : uid,
    `foodLog2:${dia}`,
    () => doc(sub(uid!, 'foodLog'), dia),
    (d) => {
      const itens = (d.itens as FoodLogItem[]) ?? [];
      // Dia novo começa com nada marcado; dia antigo com itens e sem o campo conta tudo.
      const concluidas = (d.concluidas as number[] | undefined) ?? (itens.length ? undefined : []);
      return { itens, concluidas };
    },
  );
  return DEMO ? demo : (real ?? { itens: [], concluidas: [] });
}

/** Água do dia (ml por registro). Mesma cópia local do diário (lib/offline.ts). */
export function useAgua(uid: string | undefined, dia: string) {
  const ler = () => ((demoStore.doc('foodLog', dia) as { agua?: number[] } | undefined)?.agua ?? []);
  const [demo, setDemo] = useState<number[]>(DEMO ? ler() : []);
  useEffect(() => {
    if (!DEMO) return;
    setDemo(ler());
    return demoStore.subscribe(() => setDemo(ler()));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dia]);
  const real = useDocComCache<number[]>(
    DEMO ? undefined : uid,
    `agua:${dia}`,
    () => doc(sub(uid!, 'foodLog'), dia),
    (d) => (d.agua as number[]) ?? [],
  );
  return DEMO ? demo : (real ?? []);
}
