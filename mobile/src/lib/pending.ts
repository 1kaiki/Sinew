import AsyncStorage from '@react-native-async-storage/async-storage';

import type { SessionSet } from './types';

// Treino em andamento salvo no aparelho a cada série. Se o app fechar no
// meio do treino (bateria, sistema matou o app, sem sinal na academia), as
// séries feitas não se perdem: ao abrir o mesmo treino, ele continua.

const KEY = 'sinew:treino-em-andamento';
/** Depois disso o treino abandonado é descartado. REGRA DO APP. */
export const PENDING_MAX_AGE_MS = 6 * 3600 * 1000;

export interface PendingWorkout {
  routineId: string;
  inicio: number;
  passo: number;
  /** Séries feitas, pela posição no plano do treino (refazer uma série substitui). */
  feitas: Record<number, SessionSet>;
  atualizadoEm: number;
}

export async function loadPending(now = Date.now()): Promise<PendingWorkout | null> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (!raw) return null;
    const p = JSON.parse(raw) as PendingWorkout;
    if (!p.routineId || now - p.atualizadoEm > PENDING_MAX_AGE_MS) {
      await AsyncStorage.removeItem(KEY);
      return null;
    }
    return p;
  } catch {
    return null;
  }
}

export async function savePending(p: Omit<PendingWorkout, 'atualizadoEm'>) {
  try {
    await AsyncStorage.setItem(KEY, JSON.stringify({ ...p, atualizadoEm: Date.now() }));
  } catch {
    // Sem espaço ou armazenamento indisponível: o treino segue só em memória.
  }
}

export async function clearPending() {
  try {
    await AsyncStorage.removeItem(KEY);
  } catch {
    // nada a fazer
  }
}
