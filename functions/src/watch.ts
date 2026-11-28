import { randomBytes, randomInt } from 'node:crypto';

import { getFirestore } from 'firebase-admin/firestore';
import { HttpsError, onCall, onRequest } from 'firebase-functions/v2/https';
import type { Request } from 'firebase-functions/v2/https';

import type { Routine, Session, SessionSet } from './types';

// Ponte com o relógio. O relógio não tem login: o usuário gera um código no
// app, digita no app Zepp, e o Side Service troca o código por um token de
// dispositivo. Esse token vai no header Authorization de cada chamada.

const CODE_TTL_MS = 10 * 60 * 1000;

/** App do celular → gera código de 6 dígitos para parear. */
export const createPairCode = onCall(async (req) => {
  const uid = req.auth?.uid;
  if (!uid) throw new HttpsError('unauthenticated', 'Faça login.');
  const db = getFirestore();
  const codigo = String(randomInt(0, 1_000_000)).padStart(6, '0');
  const expiraEm = Date.now() + CODE_TTL_MS;
  await db.collection('pairCodes').doc(codigo).set({ uid, expiraEm });
  return { codigo, expiraEm };
});

/** Side Service → POST { codigo } → { token } */
export const pairDevice = onRequest(async (req, res) => {
  if (req.method !== 'POST') {
    res.status(405).send('Use POST');
    return;
  }
  const codigo = String(req.body?.codigo ?? '').trim();
  const db = getFirestore();
  const ref = db.collection('pairCodes').doc(codigo);
  const snap = await ref.get();
  const data = snap.data() as { uid: string; expiraEm: number } | undefined;
  if (!data || data.expiraEm < Date.now()) {
    res.status(400).json({ erro: 'Código inválido ou expirado.' });
    return;
  }
  const token = randomBytes(24).toString('hex');
  await db.collection('devices').doc(token).set({ uid: data.uid, pareadoEm: Date.now(), ultimoSync: null });
  await ref.delete();
  res.json({ token });
});

async function uidFromToken(req: Request): Promise<string | null> {
  const auth = req.get('authorization') ?? '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
  if (!token) return null;
  const snap = await getFirestore().collection('devices').doc(token).get();
  if (!snap.exists) return null;
  await snap.ref.update({ ultimoSync: Date.now() });
  return (snap.data() as { uid: string }).uid;
}

/** Side Service → GET → treinos do usuário no formato que o relógio usa. */
export const watchRoutines = onRequest(async (req, res) => {
  const uid = await uidFromToken(req);
  if (!uid) {
    res.status(401).json({ erro: 'Relógio não pareado.' });
    return;
  }
  const snap = await getFirestore().collection('users').doc(uid).collection('routines').orderBy('ordem').get();
  const routines = snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Routine);
  res.json({ routines });
});

function isValidSet(s: SessionSet) {
  return typeof s.exerciseId === 'string' && typeof s.cargaKg === 'number' && typeof s.reps === 'number';
}

/** Side Service → POST { session } → salva o treino feito no relógio. */
export const watchSession = onRequest(async (req, res) => {
  if (req.method !== 'POST') {
    res.status(405).send('Use POST');
    return;
  }
  const uid = await uidFromToken(req);
  if (!uid) {
    res.status(401).json({ erro: 'Relógio não pareado.' });
    return;
  }
  const s = req.body?.session as (Session & { localId?: string }) | undefined;
  if (!s || !Array.isArray(s.sets) || !s.sets.every(isValidSet)) {
    res.status(400).json({ erro: 'Sessão inválida.' });
    return;
  }
  // O id local do relógio evita duplicar a sessão se o envio for repetido.
  const id = s.localId ? `w-${String(s.localId).replace(/[^\w-]/g, '')}` : undefined;
  const col = getFirestore().collection('users').doc(uid).collection('sessions');
  const ref = id ? col.doc(id) : col.doc();
  await ref.set({
    routineId: String(s.routineId),
    routineNome: String(s.routineNome),
    inicio: Number(s.inicio),
    fim: Number(s.fim),
    origem: 'relogio',
    ...(s.fcMedia ? { fcMedia: Math.round(Number(s.fcMedia)) } : {}),
    sets: s.sets,
  });
  res.json({ ok: true, id: ref.id });
});
