import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  writeBatch,
  type DocumentData,
} from 'firebase/firestore';
import { useEffect, useState } from 'react';

import { demoStore, DEMO } from './demo';
import { db } from './firebase';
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
const sem = <T extends object>(o: T) => {
  // Firestore não aceita undefined.
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(o)) if (v !== undefined) out[k] = v;
  return out as T;
};

export async function saveProfile(uid: string, profile: Profile) {
  if (DEMO) return demoStore.setProfile(profile);
  await setDoc(userDoc(uid), sem(profile), { merge: true });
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
export async function saveFoodLog(uid: string, dia: string, itens: FoodLogItem[]) {
  if (DEMO) return demoStore.put('foodLog', { id: dia, itens });
  await setDoc(doc(sub(uid, 'foodLog'), dia), { itens: itens.map(sem) });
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
    const q = query(sub(uid, name), orderBy(order.field, order.dir), limit(max));
    return onSnapshot(q, (snap) => {
      setItems(snap.docs.map((d) => ({ id: d.id, ...(d.data() as DocumentData) }) as T));
      setLoading(false);
    });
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

export function useDietPlan(uid?: string) {
  const [plan, setPlan] = useState<DietPlan | null>(DEMO ? demoStore.diet() : null);
  useEffect(() => {
    if (!uid) return;
    if (DEMO) return demoStore.subscribe(() => setPlan(demoStore.diet()));
    return onSnapshot(doc(db, 'users', uid, 'diet', 'current'), (s) => setPlan(s.exists() ? (s.data() as DietPlan) : null));
  }, [uid]);
  return plan;
}

/** Diário de um dia, em tempo real. */
export function useFoodLog(uid: string | undefined, dia: string) {
  const [itens, setItens] = useState<FoodLogItem[]>(DEMO ? demoStore.foodLog(dia) : []);
  useEffect(() => {
    if (!uid) return;
    if (DEMO) {
      setItens(demoStore.foodLog(dia));
      return demoStore.subscribe(() => setItens(demoStore.foodLog(dia)));
    }
    return onSnapshot(doc(sub(uid, 'foodLog'), dia), (s) => setItens(s.exists() ? ((s.data().itens as FoodLogItem[]) ?? []) : []));
  }, [uid, dia]);
  return itens;
}
