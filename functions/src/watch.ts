import { createHash, randomBytes, randomInt } from 'node:crypto';

import { getFirestore } from 'firebase-admin/firestore';
import { HttpsError, onCall, onRequest } from 'firebase-functions/v2/https';
import type { Request } from 'firebase-functions/v2/https';

import type { Routine, Session, SessionSet } from './types';
import { passoCarga } from './stats';

// Ponte com o relógio. O relógio não tem login: o usuário gera um código no
// app, digita no app Zepp, e o Side Service troca o código por um token de
// dispositivo. Esse token vai no header Authorization de cada chamada.

const CODE_TTL_MS = 10 * 60 * 1000;
/** Tentativas erradas de código por IP antes de bloquear por 15 min. REGRA DO APP. */
const MAX_TENTATIVAS = 10;
const BLOQUEIO_MS = 15 * 60 * 1000;
/** Limites de uma sessão enviada pelo relógio (evita lixo no banco). */
const MAX_SETS = 300;

/** Id público do relógio: hash do token, para o app listar sem ver o token. */
export const deviceId = (token: string) => createHash('sha256').update(token).digest('hex').slice(0, 16);

/** App do celular → gera código de 6 dígitos para parear. */
export const createPairCode = onCall(async (req) => {
  const uid = req.auth?.uid;
  if (!uid) throw new HttpsError('unauthenticated', 'Faça login.');
  const db = getFirestore();
  const expiraEm = Date.now() + CODE_TTL_MS;
  // Sorteia até achar um código livre (ou vencido), sem sobrescrever o de outra pessoa.
  for (let i = 0; i < 5; i++) {
    const codigo = String(randomInt(0, 1_000_000)).padStart(6, '0');
    const ref = db.collection('pairCodes').doc(codigo);
    const livre = await db.runTransaction(async (tx) => {
      const atual = (await tx.get(ref)).data() as { expiraEm: number } | undefined;
      if (atual && atual.expiraEm > Date.now()) return false;
      tx.set(ref, { uid, expiraEm });
      return true;
    });
    if (livre) return { codigo, expiraEm };
  }
  throw new HttpsError('unavailable', 'Tente de novo.');
});

/** Side Service → POST { codigo } → { token } */
export const pairDevice = onRequest(async (req, res) => {
  if (req.method !== 'POST') {
    res.status(405).send('Use POST');
    return;
  }
  const db = getFirestore();
  // Freio contra quem tenta adivinhar códigos: conta erros por IP.
  const ip = createHash('sha256').update(String(req.ip ?? 'desconhecido')).digest('hex').slice(0, 24);
  const tentativasRef = db.collection('pairAttempts').doc(ip);
  const tentativas = (await tentativasRef.get()).data() as { erros: number; desde: number } | undefined;
  const janelaAtiva = tentativas && Date.now() - tentativas.desde < BLOQUEIO_MS;
  if (janelaAtiva && tentativas.erros >= MAX_TENTATIVAS) {
    res.status(429).json({ erro: 'Muitas tentativas. Espere 15 minutos.' });
    return;
  }
  const codigo = String(req.body?.codigo ?? '').trim();
  const valido = /^\d{6}$/.test(codigo);
  const ref = db.collection('pairCodes').doc(valido ? codigo : '_');
  const data = valido ? ((await ref.get()).data() as { uid: string; expiraEm: number } | undefined) : undefined;
  if (!data || data.expiraEm < Date.now()) {
    await tentativasRef.set(janelaAtiva ? { erros: tentativas.erros + 1, desde: tentativas.desde } : { erros: 1, desde: Date.now() });
    res.status(400).json({ erro: 'Código inválido ou expirado.' });
    return;
  }
  const token = randomBytes(24).toString('hex');
  const agora = Date.now();
  await db.collection('devices').doc(token).set({ uid: data.uid, pareadoEm: agora, ultimoSync: null });
  // Cópia sem o token, para o app mostrar o relógio pareado.
  await db.collection('users').doc(data.uid).collection('devices').doc(deviceId(token)).set({ pareadoEm: agora, ultimoSync: null });
  await ref.delete();
  res.json({ token });
});

/**
 * App do celular → desliga um relógio pareado. O token dele deixa de valer
 * na hora: o relógio volta a funcionar sozinho até ser pareado de novo.
 */
export const unpairDevice = onCall(async (req) => {
  const uid = req.auth?.uid;
  if (!uid) throw new HttpsError('unauthenticated', 'Faça login.');
  const id = String(req.data?.deviceId ?? '');
  if (!/^[0-9a-f]{16}$/.test(id)) throw new HttpsError('invalid-argument', 'Relógio inválido.');
  const db = getFirestore();
  // O app só conhece o id público (hash do token); acha o token pelo dono.
  const tokens = await db.collection('devices').where('uid', '==', uid).get();
  const batch = db.batch();
  for (const d of tokens.docs) if (deviceId(d.id) === id) batch.delete(d.ref);
  batch.delete(db.collection('users').doc(uid).collection('devices').doc(id));
  await batch.commit();
  return { ok: true };
});

async function uidFromToken(req: Request): Promise<string | null> {
  const auth = req.get('authorization') ?? '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
  if (!token) return null;
  const snap = await getFirestore().collection('devices').doc(token).get();
  if (!snap.exists) return null;
  const uid = (snap.data() as { uid: string }).uid;
  const agora = Date.now();
  await Promise.all([
    snap.ref.update({ ultimoSync: agora }),
    getFirestore().collection('users').doc(uid).collection('devices').doc(deviceId(token)).set({ ultimoSync: agora }, { merge: true }),
  ]);
  return uid;
}

/** Side Service → GET → treinos do usuário no formato que o relógio usa. */
export const watchRoutines = onRequest(async (req, res) => {
  const uid = await uidFromToken(req);
  if (!uid) {
    res.status(401).json({ erro: 'Relógio não pareado.' });
    return;
  }
  const snap = await getFirestore().collection('users').doc(uid).collection('routines').orderBy('ordem').get();
  // passoKg: de quanto em quanto a carga muda nos botões do relógio (passoCarga).
  const routines = snap.docs.map((d) => {
    const r = { id: d.id, ...d.data() } as Routine;
    return { ...r, exercicios: (r.exercicios ?? []).map((e) => ({ ...e, passoKg: passoCarga(e.exerciseId) })) };
  });
  res.json({ routines });
});

const finito = (v: unknown, min: number, max: number) => typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max;

export function isValidSet(s: SessionSet) {
  return (
    !!s &&
    typeof s.exerciseId === 'string' &&
    s.exerciseId.length > 0 &&
    s.exerciseId.length <= 80 &&
    typeof s.nome === 'string' &&
    s.nome.length <= 80 &&
    typeof s.grupo === 'string' &&
    (s.tipo === 'prep' || s.tipo === 'valida') &&
    finito(s.cargaKg, 0, 1000) &&
    (s.porLado === undefined || typeof s.porLado === 'boolean') &&
    finito(s.reps, 0, 200) &&
    finito(s.inicio, 0, 9e15) &&
    finito(s.fim, 0, 9e15) &&
    finito(s.descansoSeg, 0, 3600)
  );
}

/** Só os campos conhecidos de cada série. */
const limparSet = (s: SessionSet): SessionSet => ({
  exerciseId: s.exerciseId,
  nome: s.nome,
  grupo: s.grupo,
  tipo: s.tipo,
  cargaKg: s.cargaKg,
  ...(s.porLado ? { porLado: true } : {}),
  reps: s.reps,
  inicio: s.inicio,
  fim: s.fim,
  descansoSeg: s.descansoSeg,
  ...(finito(s.metaKg, 0, 1000) && finito(s.metaReps, 0, 200) ? { metaKg: s.metaKg, metaReps: s.metaReps } : {}),
});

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
  // Treino apagado no relógio (Descartar/Apagar): some da conta também. Só
  // apaga sessão que veio deste relógio (id "w-...") e é do dono do token.
  if (req.body?.apagar !== undefined) {
    const localId = String(req.body.apagar).replace(/[^\w-]/g, '').slice(0, 40);
    if (!localId) {
      res.status(400).json({ erro: 'Treino inválido.' });
      return;
    }
    await getFirestore().collection('users').doc(uid).collection('sessions').doc(`w-${localId}`).delete();
    res.json({ ok: true });
    return;
  }
  const s = req.body?.session as (Session & { localId?: string }) | undefined;
  if (
    !s ||
    !Array.isArray(s.sets) ||
    s.sets.length === 0 ||
    s.sets.length > MAX_SETS ||
    !s.sets.every(isValidSet) ||
    !finito(s.inicio, 0, 9e15) ||
    !finito(s.fim, s.inicio, 9e15)
  ) {
    res.status(400).json({ erro: 'Sessão inválida.' });
    return;
  }
  // O id local do relógio evita duplicar a sessão se o envio for repetido.
  const id = s.localId ? `w-${String(s.localId).replace(/[^\w-]/g, '')}` : undefined;
  const col = getFirestore().collection('users').doc(uid).collection('sessions');
  const ref = id ? col.doc(id) : col.doc();
  await ref.set({
    routineId: String(s.routineId ?? '').slice(0, 80),
    routineNome: String(s.routineNome ?? 'Treino').slice(0, 40),
    inicio: Number(s.inicio),
    fim: Number(s.fim),
    origem: 'relogio',
    ...(finito(s.fcMedia, 30, 250) ? { fcMedia: Math.round(Number(s.fcMedia)) } : {}),
    sets: s.sets.map(limparSet),
  });
  res.json({ ok: true, id: ref.id });
});
