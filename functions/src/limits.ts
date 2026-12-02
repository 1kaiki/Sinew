import { FieldValue, getFirestore, type DocumentReference } from 'firebase-admin/firestore';
import { HttpsError } from 'firebase-functions/v2/https';

// Limite diário de chamadas à IA por conta, para controlar o custo da API.
// O contador fica em users/{uid}/limits/{AAAA-MM-DD} e sobe numa transação,
// então duas chamadas ao mesmo tempo não passam do limite.

/** Dia no horário de Brasília (UTC-3, sem horário de verão desde 2019). */
export function diaBrasil(now = Date.now()) {
  return new Date(now - 3 * 3600 * 1000).toISOString().slice(0, 10);
}

export async function consumirLimite(uid: string, tipo: 'coach' | 'dieta', limite: number, now = Date.now()) {
  const db = getFirestore();
  const ref = db.collection('users').doc(uid).collection('limits').doc(diaBrasil(now));
  await db.runTransaction(async (tx) => {
    const atual = ((await tx.get(ref)).data()?.[tipo] as number | undefined) ?? 0;
    if (atual >= limite) {
      throw new HttpsError('resource-exhausted', `Limite de ${limite} por dia atingido. Volta amanhã.`);
    }
    tx.set(ref, { [tipo]: atual + 1 }, { merge: true });
  });
  return ref;
}

/**
 * Devolve o uso quando a IA falhou: o usuário não perde uma pergunta do dia
 * por erro do servidor. Recebe a ref do dia em que o uso foi contado.
 */
export async function devolverLimite(ref: DocumentReference, tipo: 'coach' | 'dieta') {
  try {
    await ref.set({ [tipo]: FieldValue.increment(-1) }, { merge: true });
  } catch (e) {
    console.error('Não deu pra devolver o limite', e);
  }
}
