import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { HttpsError, onCall } from 'firebase-functions/v2/https';

// Conta e privacidade (LGPD): exportar e apagar os dados do usuário.

const SUBCOLECOES = ['routines', 'sessions', 'bodyMetrics', 'diet', 'foodLog', 'exercises', 'divisions', 'stats', 'coachMessages', 'devices', 'limits'];

/** Devolve tudo o que está em users/{uid}, para o usuário guardar. */
export const exportMyData = onCall(async (req) => {
  const uid = req.auth?.uid;
  if (!uid) throw new HttpsError('unauthenticated', 'Faça login.');
  const user = getFirestore().collection('users').doc(uid);
  const perfil = (await user.get()).data() ?? null;
  const dados: Record<string, unknown> = { exportadoEm: new Date().toISOString(), perfil };
  for (const nome of SUBCOLECOES) {
    if (nome === 'limits') continue;
    const snap = await user.collection(nome).get();
    dados[nome] = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  }
  return dados;
});

/**
 * Apaga users/{uid} com todas as subcoleções, os relógios pareados (os
 * tokens deixam de funcionar) e a conta de login.
 */
export const deleteAccount = onCall(async (req) => {
  const uid = req.auth?.uid;
  if (!uid) throw new HttpsError('unauthenticated', 'Faça login.');
  const db = getFirestore();
  const tokens = await db.collection('devices').where('uid', '==', uid).get();
  const codigos = await db.collection('pairCodes').where('uid', '==', uid).get();
  const batch = db.batch();
  for (const d of [...tokens.docs, ...codigos.docs]) batch.delete(d.ref);
  await batch.commit();
  // O documento do perfil sai primeiro: assim a function das estatísticas
  // (onSessionWritten) vê a conta sumida e não recria nada enquanto as
  // sessões são apagadas.
  const user = db.collection('users').doc(uid);
  await user.delete();
  await db.recursiveDelete(user);
  await getAuth().deleteUser(uid);
  return { ok: true };
});
