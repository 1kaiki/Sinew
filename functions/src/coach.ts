import { getFirestore } from 'firebase-admin/firestore';
import { HttpsError, onCall } from 'firebase-functions/v2/https';

import { ANTHROPIC_API_KEY, structured } from './ai';
import { EXERCISES, MUSCLE_LABEL } from './data/exercises';
import { exerciseProgress, summarizeGroups, WEEKLY_SETS_REF } from './stats';
import type { CoachMessage, CoachProposal, Profile, Routine, RoutineExercise, Session } from './types';

const LIMITE_DIARIO = 30;

interface CoachOutput {
  texto: string;
  diagnostico?: string;
  proposta?: CoachProposal;
}

const SYSTEM = `Você é o coach de musculação do app Forja. Fala português do Brasil, de forma direta e informal, como um treinador experiente.

Regras:
- Baseie TODO diagnóstico nos dados fornecidos (séries válidas por semana, tendência de carga, treinos atuais). Cite os números. Nunca invente medidas corporais ou dados que não estão no contexto.
- "Séries válidas" são as séries pesadas, perto da falha. As de preparação não contam para volume.
- A faixa de referência é de ${WEEKLY_SETS_REF.min} a ${WEEKLY_SETS_REF.max} séries válidas por semana por grupo muscular.
- Quando fizer sentido mudar o treino, preencha "proposta" com UMA mudança concreta num treino existente: exercícios a adicionar (use só ids da biblioteca) e/ou ids a remover. Explique o motivo em uma frase.
- Respeite a divisão e os dias por semana do usuário. Prefira ajustar a divisão atual a criar uma nova.
- Se o usuário falar de dor, lesão ou sintoma, não prescreva: oriente procurar um fisioterapeuta ou médico.
- Respostas curtas: "texto" com no máximo 5 frases.`;

function contexto(profile: Profile | undefined, routines: Routine[], sessions: Session[]) {
  const grupos = summarizeGroups(sessions, 8)
    .map((g) =>
      `${MUSCLE_LABEL[g.grupo]} (${g.grupo}): ${g.seriesPorSemana.toFixed(1)} séries válidas/sem, carga ${g.tendenciaCarga >= 0 ? '+' : ''}${g.tendenciaCarga.toFixed(1)}%, status ${g.status}`,
    )
    .join('\n');
  const progresso = exerciseProgress(sessions)
    .slice(0, 15)
    .map((e) => {
      const ult = e.pontos.slice(-4).map((p) => `${p.cargaKg}kg×${p.reps}`).join(' → ');
      return `${e.nome}: ${ult}`;
    })
    .join('\n');
  const treinos = routines
    .map(
      (r) =>
        `[${r.id}] ${r.nome}: ` +
        r.exercicios
          .map((e) => `${e.nome} (${e.exerciseId}) ${e.seriesPrep}+${e.seriesValidas} séries, ${e.cargaAlvoKg}kg×${e.repsAlvo}`)
          .join('; '),
    )
    .join('\n');
  const biblioteca = EXERCISES.map((e) => `${e.id} | ${e.nome} | ${e.grupo}`).join('\n');

  return `PERFIL
${profile ? `${profile.sexo}, ${profile.alturaCm} cm, ${profile.pesoKg} kg, nível ${profile.nivel}, objetivo ${profile.objetivo}, ${profile.diasPorSemana} dias/semana` : 'sem perfil'}

TREINOS ATUAIS
${treinos || 'nenhum'}

ÚLTIMAS 8 SEMANAS POR GRUPO (${sessions.length} sessões)
${grupos}

EVOLUÇÃO DE CARGA (melhor série válida por sessão)
${progresso || 'sem dados'}

BIBLIOTECA DE EXERCÍCIOS (id | nome | grupo)
${biblioteca}`;
}

const SCHEMA = {
  type: 'object' as const,
  properties: {
    texto: { type: 'string', description: 'Resposta ao usuário, até 5 frases.' },
    diagnostico: { type: 'string', description: 'Situação atual do que o usuário perguntou, com números. Opcional.' },
    proposta: {
      type: 'object',
      description: 'Mudança concreta num treino existente. Só quando fizer sentido.',
      properties: {
        routineId: { type: 'string' },
        adicionar: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              exerciseId: { type: 'string' },
              seriesPrep: { type: 'integer' },
              seriesValidas: { type: 'integer' },
              repsAlvo: { type: 'integer' },
              cargaAlvoKg: { type: 'number' },
            },
            required: ['exerciseId', 'seriesPrep', 'seriesValidas', 'repsAlvo'],
          },
        },
        removerExerciseIds: { type: 'array', items: { type: 'string' } },
        motivo: { type: 'string' },
      },
      required: ['routineId', 'adicionar', 'removerExerciseIds', 'motivo'],
    },
  },
  required: ['texto'],
};

type RawProposal = {
  routineId: string;
  adicionar: { exerciseId: string; seriesPrep: number; seriesValidas: number; repsAlvo: number; cargaAlvoKg?: number }[];
  removerExerciseIds: string[];
  motivo: string;
};

/** Confere ids e completa a proposta com nomes e descansos padrão. */
function normalizeProposal(raw: RawProposal | undefined, routines: Routine[]): CoachProposal | undefined {
  if (!raw) return undefined;
  const routine = routines.find((r) => r.id === raw.routineId);
  if (!routine) return undefined;
  const adicionar: RoutineExercise[] = [];
  for (const a of raw.adicionar ?? []) {
    const ex = EXERCISES.find((e) => e.id === a.exerciseId);
    if (!ex) continue;
    adicionar.push({
      exerciseId: ex.id,
      nome: ex.nome,
      grupo: ex.grupo,
      seriesPrep: Math.max(0, Math.min(4, a.seriesPrep)),
      seriesValidas: Math.max(1, Math.min(4, a.seriesValidas)),
      descansoPrepSeg: 60,
      descansoValidaSeg: 120,
      cargaAlvoKg: a.cargaAlvoKg ?? 0,
      repsAlvo: a.repsAlvo,
    });
  }
  const ids = new Set(routine.exercicios.map((e) => e.exerciseId));
  const remover = (raw.removerExerciseIds ?? []).filter((id) => ids.has(id));
  if (adicionar.length === 0 && remover.length === 0) return undefined;
  return { routineId: routine.id, routineNome: routine.nome, adicionar, removerExerciseIds: remover, motivo: raw.motivo };
}

export const coachChat = onCall({ secrets: [ANTHROPIC_API_KEY], timeoutSeconds: 120 }, async (req) => {
  const uid = req.auth?.uid;
  if (!uid) throw new HttpsError('unauthenticated', 'Faça login.');
  const mensagem = String(req.data?.mensagem ?? '').trim().slice(0, 1000);
  if (!mensagem) throw new HttpsError('invalid-argument', 'Mensagem vazia.');

  const db = getFirestore();
  const user = db.collection('users').doc(uid);
  const msgs = user.collection('coachMessages');

  // Limite diário de perguntas por conta, para controlar o custo da API.
  const inicioDoDia = new Date();
  inicioDoDia.setHours(0, 0, 0, 0);
  const hoje = await msgs.where('papel', '==', 'usuario').where('criadoEm', '>=', inicioDoDia.getTime()).count().get();
  if (hoje.data().count >= LIMITE_DIARIO) {
    throw new HttpsError('resource-exhausted', `Limite de ${LIMITE_DIARIO} perguntas por dia atingido.`);
  }

  const desde = Date.now() - 8 * 7 * 86400000;
  const [profileSnap, routinesSnap, sessionsSnap, historicoSnap] = await Promise.all([
    user.get(),
    user.collection('routines').orderBy('ordem').get(),
    user.collection('sessions').where('inicio', '>=', desde).get(),
    msgs.orderBy('criadoEm', 'desc').limit(10).get(),
  ]);
  const profile = profileSnap.data() as Profile | undefined;
  const routines = routinesSnap.docs.map((d) => ({ id: d.id, ...d.data() }) as Routine);
  const sessions = sessionsSnap.docs.map((d) => ({ id: d.id, ...d.data() }) as Session);
  const historico = historicoSnap.docs.map((d) => d.data() as CoachMessage).reverse();

  await msgs.add({ papel: 'usuario', texto: mensagem, criadoEm: Date.now() });

  const out = await structured<CoachOutput & { proposta?: RawProposal }>({
    system: SYSTEM,
    name: 'responder_coach',
    description: 'Responde ao usuário com texto, diagnóstico opcional e proposta opcional de mudança no treino.',
    schema: SCHEMA,
    messages: [
      { role: 'user', content: `CONTEXTO DO USUÁRIO\n${contexto(profile, routines, sessions)}` },
      { role: 'assistant', content: 'Entendido. Vou usar esses dados.' },
      ...historico.map((m) => ({
        role: m.papel === 'usuario' ? ('user' as const) : ('assistant' as const),
        content: m.texto || '...',
      })),
      { role: 'user', content: mensagem },
    ],
  });

  const proposta = normalizeProposal(out.proposta as RawProposal | undefined, routines);
  const reply: Omit<CoachMessage, 'id'> = {
    papel: 'coach',
    texto: out.texto,
    ...(out.diagnostico ? { diagnostico: out.diagnostico } : {}),
    ...(proposta ? { proposta, propostaStatus: 'pendente' as const } : {}),
    criadoEm: Date.now(),
  };
  await msgs.add(reply);
  return { texto: reply.texto, diagnostico: reply.diagnostico, proposta: reply.proposta };
});

/** Aplica no treino uma proposta que o usuário aprovou. */
export const applyCoachProposal = onCall(async (req) => {
  const uid = req.auth?.uid;
  if (!uid) throw new HttpsError('unauthenticated', 'Faça login.');
  const messageId = String(req.data?.messageId ?? '');
  const db = getFirestore();
  const user = db.collection('users').doc(uid);
  const msgRef = user.collection('coachMessages').doc(messageId);

  await db.runTransaction(async (tx) => {
    const msg = (await tx.get(msgRef)).data() as CoachMessage | undefined;
    if (!msg?.proposta) throw new HttpsError('not-found', 'Proposta não encontrada.');
    if (msg.propostaStatus === 'aplicada') return;
    const p = msg.proposta;
    const routineRef = user.collection('routines').doc(p.routineId);
    const routine = (await tx.get(routineRef)).data() as Omit<Routine, 'id'> | undefined;
    if (!routine) throw new HttpsError('not-found', 'Treino não encontrado.');
    const remover = new Set(p.removerExerciseIds);
    const exercicios = [...routine.exercicios.filter((e) => !remover.has(e.exerciseId)), ...p.adicionar];
    tx.update(routineRef, { exercicios, atualizadoEm: Date.now() });
    tx.update(msgRef, { propostaStatus: 'aplicada' });
  });
  return { ok: true };
});
