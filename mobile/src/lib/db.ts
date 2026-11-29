import {
  addDoc,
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

import { SEED_ROUTINES } from '@/data/seed';
import { DEMO, demoCoach, demoDiet, demoMetrics, demoRoutines, demoSessions } from './demo';
import { db } from './firebase';
import type {
  BodyMetric,
  CoachMessage,
  DietPlan,
  Profile,
  Routine,
  Session,
  WeeklyStats,
} from './types';

// Tudo do usuário fica em users/{uid}/... As regras do Firestore só deixam
// o próprio dono ler e escrever, então cada conta é isolada.
const userDoc = (uid: string) => doc(db, 'users', uid);
const sub = (uid: string, name: string) => collection(db, 'users', uid, name);

export async function saveProfile(uid: string, profile: Profile) {
  if (DEMO) return;
  await setDoc(userDoc(uid), profile, { merge: true });
}

export async function seedRoutines(uid: string) {
  if (DEMO) return;
  const batch = writeBatch(db);
  for (const r of SEED_ROUTINES) {
    batch.set(doc(sub(uid, 'routines'), r.id), { ...r, atualizadoEm: Date.now() });
  }
  await batch.commit();
}

export async function saveRoutine(uid: string, routine: Routine) {
  if (DEMO) return;
  const { id, ...data } = routine;
  await setDoc(doc(sub(uid, 'routines'), id), { ...data, atualizadoEm: Date.now() });
}

export async function deleteRoutine(uid: string, id: string) {
  if (DEMO) return;
  await deleteDoc(doc(sub(uid, 'routines'), id));
}

/**
 * Salva a sessão sem esperar o servidor: o id sai na hora e a tela segue,
 * mesmo sem sinal na academia. `gravado` resolve quando o Firestore confirma.
 */
export function saveSession(uid: string, session: Omit<Session, 'id'>) {
  if (DEMO) return { id: demoSessions[0].id, gravado: Promise.resolve() };
  const ref = doc(sub(uid, 'sessions'));
  const gravado = setDoc(ref, session);
  return { id: ref.id, gravado };
}

export async function addBodyMetric(uid: string, metric: Omit<BodyMetric, 'id'>) {
  if (DEMO) return;
  await addDoc(sub(uid, 'bodyMetrics'), metric);
}

export async function saveDietPlan(uid: string, plan: DietPlan) {
  if (DEMO) return;
  await setDoc(doc(db, 'users', uid, 'diet', 'current'), plan);
}

export async function getLatestSessions(uid: string, n = 20): Promise<Session[]> {
  const snap = await getDocs(query(sub(uid, 'sessions'), orderBy('inicio', 'desc'), limit(n)));
  return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Session, 'id'>) }));
}

// Hook genérico: escuta uma coleção em tempo real e devolve a lista com id.
const DEMO_DATA: Record<string, unknown[]> = {
  routines: demoRoutines,
  sessions: demoSessions,
  bodyMetrics: demoMetrics,
  coachMessages: demoCoach,
  devices: [{ id: 'demo', pareadoEm: Date.now() - 86400000 * 20, ultimoSync: Date.now() - 300000 }],
  stats: [],
};

function useCollection<T>(
  uid: string | undefined,
  name: string,
  order: { field: string; dir: 'asc' | 'desc' },
  max = 100,
) {
  const [items, setItems] = useState<T[]>(DEMO ? ((DEMO_DATA[name] ?? []).slice(0, max) as T[]) : []);
  const [loading, setLoading] = useState(!DEMO);
  useEffect(() => {
    if (!uid || DEMO) return;
    const q = query(sub(uid, name), orderBy(order.field, order.dir), limit(max));
    return onSnapshot(q, (snap) => {
      setItems(snap.docs.map((d) => ({ id: d.id, ...(d.data() as DocumentData) }) as T));
      setLoading(false);
    });
  }, [uid, name, order.field, order.dir, max]);
  return { items, loading };
}

export const useRoutines = (uid?: string) =>
  useCollection<Routine>(uid, 'routines', { field: 'ordem', dir: 'asc' });
export const useSessions = (uid?: string, max = 60) =>
  useCollection<Session>(uid, 'sessions', { field: 'inicio', dir: 'desc' }, max);
export const useBodyMetrics = (uid?: string) =>
  useCollection<BodyMetric>(uid, 'bodyMetrics', { field: 'data', dir: 'desc' });
export const useWeeklyStats = (uid?: string) =>
  useCollection<WeeklyStats & { id: string }>(uid, 'stats', { field: 'semana', dir: 'desc' }, 12);
export const useCoachMessages = (uid?: string) =>
  useCollection<CoachMessage>(uid, 'coachMessages', { field: 'criadoEm', dir: 'asc' }, 200);

/** Relógios pareados. Escritos só pelo backend (functions/src/watch.ts). */
export interface Device {
  id: string;
  pareadoEm: number;
  ultimoSync: number | null;
}
export const useDevices = (uid?: string) =>
  useCollection<Device>(uid, 'devices', { field: 'pareadoEm', dir: 'desc' }, 5);

export function useDietPlan(uid?: string) {
  const [plan, setPlan] = useState<DietPlan | null>(DEMO ? demoDiet : null);
  useEffect(() => {
    if (!uid || DEMO) return;
    return onSnapshot(doc(db, 'users', uid, 'diet', 'current'), (s) =>
      setPlan(s.exists() ? (s.data() as DietPlan) : null),
    );
  }, [uid]);
  return plan;
}
