import { FieldPath, getFirestore } from 'firebase-admin/firestore';
import { HttpsError, onCall } from 'firebase-functions/v2/https';

import { consumirLimite, devolverLimite } from './limits';
import { ANTHROPIC_API_KEY, semCobranca, structured } from './ai';
import { EVIDENCE, EVIDENCE_IDS } from './data/evidence';
import { DIAS_CONSUMO, diaId, resumoDieta } from './dietContext';
import { EXERCISES, MUSCLE_LABEL } from './data/exercises';
import { normalizeProposal, type RawProposal } from './proposal';
import { exerciseProgress, MAX_REPS_FOR_1RM, summarizeGroups, WEEKLY_SETS_REF } from './stats';
import type { BodyMetric, CoachMessage, DietPlan, FoodLogDay, Profile, Routine, Session } from './types';

const LIMITE_DIARIO = 30;

interface CoachOutput {
  texto: string;
  diagnostico?: string;
  fontes?: string[];
  semEvidencia?: boolean;
}

const BASE = EVIDENCE.map(
  (e) => `[${e.id}] ${e.autores} (${e.ano}), ${e.tipo}. Achado: ${e.achado} Uso no app: ${e.usoNoApp}${e.limitacoes ? ` Limitações: ${e.limitacoes}` : ''}`,
).join('\n');

const SYSTEM = `Você é o coach de treino e dieta do app Sinew. Fala português do Brasil, direto e informal. Treino e dieta andam juntos: quando a pergunta envolver resultado (ganhar massa, perder gordura, força, peso parado), olhe os dois nos DADOS DO USUÁRIO.

REGRA PRINCIPAL: tudo o que você afirmar ou recomendar precisa estar apoiado na BASE DE EVIDÊNCIAS abaixo ou nos DADOS DO USUÁRIO. Você não usa conhecimento próprio, não cita estudos fora da base e não inventa números.
- Coloque em "fontes" os ids da base que sustentam a resposta. Sem id, sem recomendação.
- Se a pergunta não for coberta pela base (ex.: lesão, dor, doença, remédio, hormônio, suplemento que não seja creatina, técnica de execução), responda que não há evidência na base do app para isso, marque "semEvidencia": true e sugira um profissional (médico, fisioterapeuta, nutricionista ou educador físico).
- Diferencie evidência de dado do usuário: "pelos seus treinos..." para dados, "estudos mostram..." só com id.
- Mostre a força da evidência quando importar (meta-análise, revisão, estudo único) e cite a limitação quando ela mudar a decisão.
- Diagnóstico sempre com números dos DADOS DO USUÁRIO. Nunca estime medidas corporais.
- "Séries válidas" = séries perto da falha (robinson2024-falha). Séries de preparação não contam. Músculo secundário conta 0,5 (pelland2026-volume).
- Faixa recomendada: ${WEEKLY_SETS_REF.min} a ${WEEKLY_SETS_REF.max} séries válidas por músculo por semana (schoenfeld2017-volume, bazvalle2022-volume).
- O 1RM estimado só existe para séries de até ${MAX_REPS_FOR_1RM} repetições (mayhew2008-1rm).
- Proposta de mudança de treino: UMA mudança num treino existente, só com ids da biblioteca de exercícios, com "fontes" próprias. Respeite a divisão e os dias da pessoa.
- Dieta: analise a seção DIETA dos dados (meta x consumo registrado, proteína em g/kg, peso) e relacione com o treino, sempre com ids da base. As metas de calorias e macros são da fórmula do app: não invente outros números de meta nem monte cardápio. Para mudar a meta, mande a pessoa à tela de Dieta (ajuste semanal, que ela aprova). Sem registro no diário, diga que falta dado em vez de supor. A seção também traz a água registrada e a meta de beber (efsa2010-agua); comente quando ajudar a responder.
- Respostas curtas: "texto" com no máximo 5 frases.

BASE DE EVIDÊNCIAS
${BASE}

BIBLIOTECA DE EXERCÍCIOS (id | nome | grupo)
${EXERCISES.map((e) => `${e.id} | ${e.nome} | ${e.grupo}`).join('\n')}`;
// A biblioteca fica no system (igual em toda chamada, entra no cache) e não no
// contexto do usuário: são mais de 200 exercícios.

function contexto(profile: Profile | undefined, routines: Routine[], sessions: Session[], dieta: string) {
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

  return `PERFIL
${profile ? `${profile.sexo}, ${profile.alturaCm} cm, ${profile.pesoKg} kg, nível ${profile.nivel}, objetivo ${profile.objetivo}, ${profile.diasPorSemana} dias/semana` : 'sem perfil'}

TREINOS ATUAIS
${treinos || 'nenhum'}

ÚLTIMAS 8 SEMANAS POR GRUPO (${sessions.length} sessões)
${grupos}

EVOLUÇÃO DE CARGA (melhor série válida por sessão)
${progresso || 'sem dados'}

DIETA
${dieta}`;
}

// Formato da resposta (saída estruturada). A API exige additionalProperties
// false em todo objeto e não aceita minItems/minimum: esses limites são
// conferidos em normalizeProposal e no filtro de fontes.
const SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: {
    texto: { type: 'string', description: 'Resposta ao usuário, até 5 frases.' },
    diagnostico: { type: 'string', description: 'Situação atual do que o usuário perguntou, com números dos dados dele. Opcional.' },
    fontes: {
      type: 'array',
      description: 'Ids da base de evidências que sustentam o texto. Vazio só se semEvidencia for true.',
      items: { type: 'string', enum: [...EVIDENCE_IDS] },
    },
    semEvidencia: { type: 'boolean', description: 'true quando a base não cobre a pergunta.' },
    proposta: {
      type: 'object',
      additionalProperties: false,
      description: 'Mudança concreta num treino existente. Só quando fizer sentido.',
      properties: {
        routineId: { type: 'string' },
        adicionar: {
          type: 'array',
          items: {
            type: 'object',
            additionalProperties: false,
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
        fontes: { type: 'array', description: 'Pelo menos um id.', items: { type: 'string', enum: [...EVIDENCE_IDS] } },
      },
      required: ['routineId', 'adicionar', 'removerExerciseIds', 'motivo', 'fontes'],
    },
  },
  required: ['texto', 'fontes', 'semEvidencia'],
};

export const coachChat = onCall({ secrets: [ANTHROPIC_API_KEY], timeoutSeconds: 300 }, async (req) => {
  const uid = req.auth?.uid;
  if (!uid) throw new HttpsError('unauthenticated', 'Faça login.');
  const mensagem = String(req.data?.mensagem ?? '').trim().slice(0, 1000);
  if (!mensagem) throw new HttpsError('invalid-argument', 'Mensagem vazia.');

  const db = getFirestore();
  const user = db.collection('users').doc(uid);
  const msgs = user.collection('coachMessages');

  const limiteRef = await consumirLimite(uid, 'coach', LIMITE_DIARIO);
  const perguntadoEm = Date.now();

  let out: CoachOutput & { proposta?: RawProposal };
  let profile: Profile | undefined;
  let routines: Routine[];
  try {
    const desde = Date.now() - 8 * 7 * 86400000;
    const agora = Date.now();
    const [profileSnap, routinesSnap, sessionsSnap, historicoSnap, dietSnap, foodSnap, pesoSnap] = await Promise.all([
      user.get(),
      user.collection('routines').orderBy('ordem').get(),
      user.collection('sessions').where('inicio', '>=', desde).get(),
      msgs.orderBy('criadoEm', 'desc').limit(10).get(),
      user.collection('diet').doc('current').get(),
      user.collection('foodLog').where(FieldPath.documentId(), '>=', diaId(agora - DIAS_CONSUMO * 86400000)).get(),
      user.collection('bodyMetrics').where('data', '>=', agora - 30 * 86400000).get(),
    ]);
    profile = profileSnap.data() as Profile | undefined;
    routines = routinesSnap.docs.map((d) => ({ id: d.id, ...d.data() }) as Routine);
    const sessions = sessionsSnap.docs.map((d) => ({ id: d.id, ...d.data() }) as Session);
    const historico = historicoSnap.docs.map((d) => d.data() as CoachMessage).reverse();
    const dieta = resumoDieta(
      dietSnap.data() as DietPlan | undefined,
      foodSnap.docs.map((d) => ({ id: d.id, ...d.data() }) as FoodLogDay),
      pesoSnap.docs.map((d) => ({ id: d.id, ...d.data() }) as BodyMetric),
      agora,
    );

    out = await structured<CoachOutput & { proposta?: RawProposal }>({
      system: SYSTEM,
      schema: SCHEMA,
      messages: [
        { role: 'user', content: `CONTEXTO DO USUÁRIO\n${contexto(profile, routines, sessions, dieta)}` },
        { role: 'assistant', content: 'Entendido. Vou usar esses dados.' },
        ...historico.map((m) => ({
          role: m.papel === 'usuario' ? ('user' as const) : ('assistant' as const),
          content: m.texto || '...',
        })),
        { role: 'user', content: mensagem },
      ],
    });
    if (typeof out?.texto !== 'string' || !out.texto.trim()) {
      throw new HttpsError('internal', 'A IA respondeu vazio. Tente de novo.');
    }
  } catch (e) {
    // Falhou: a pergunta não fica sem resposta na conversa. O limite do dia só
    // volta se a API não chegou a responder (nada foi cobrado).
    if (semCobranca(e)) await devolverLimite(limiteRef, 'coach');
    throw e instanceof HttpsError ? e : new HttpsError('internal', 'O coach não conseguiu responder. Tente de novo.');
  }

  const proposta = normalizeProposal(out.proposta, routines, profile);
  // Só ids que existem na base. Sem fonte válida, a resposta é marcada como
  // "sem evidência" para o app avisar o usuário.
  const fontes = (out.fontes ?? []).filter((id) => EVIDENCE_IDS.has(id));
  const semEvidencia = out.semEvidencia === true || fontes.length === 0;
  const reply: Omit<CoachMessage, 'id'> = {
    papel: 'coach',
    texto: out.texto,
    fontes,
    semEvidencia,
    ...(out.diagnostico ? { diagnostico: out.diagnostico } : {}),
    ...(proposta ? { proposta, propostaStatus: 'pendente' as const } : {}),
    criadoEm: Math.max(Date.now(), perguntadoEm + 1),
  };
  // Pergunta e resposta entram juntas, só quando a resposta deu certo.
  const batch = db.batch();
  batch.set(msgs.doc(), { papel: 'usuario', texto: mensagem, criadoEm: perguntadoEm });
  batch.set(msgs.doc(), reply);
  await batch.commit();
  return { texto: reply.texto, diagnostico: reply.diagnostico, fontes, semEvidencia, proposta: reply.proposta };
});

/** Aplica no treino uma proposta que o usuário aprovou. */
export const applyCoachProposal = onCall(async (req) => {
  const uid = req.auth?.uid;
  if (!uid) throw new HttpsError('unauthenticated', 'Faça login.');
  const messageId = String(req.data?.messageId ?? '');
  // "recusar" só marca a proposta; nada no treino muda.
  const acao = req.data?.acao === 'recusar' ? 'recusar' : 'aplicar';
  if (!messageId) throw new HttpsError('invalid-argument', 'Mensagem não informada.');
  const db = getFirestore();
  const user = db.collection('users').doc(uid);
  const msgRef = user.collection('coachMessages').doc(messageId);

  await db.runTransaction(async (tx) => {
    const msg = (await tx.get(msgRef)).data() as CoachMessage | undefined;
    if (!msg?.proposta) throw new HttpsError('not-found', 'Proposta não encontrada.');
    if (msg.propostaStatus === 'aplicada' || msg.propostaStatus === 'recusada') return;
    if (acao === 'recusar') {
      tx.update(msgRef, { propostaStatus: 'recusada' });
      return;
    }
    const p = msg.proposta;
    const routineRef = user.collection('routines').doc(p.routineId);
    const routine = (await tx.get(routineRef)).data() as Omit<Routine, 'id'> | undefined;
    if (!routine) throw new HttpsError('not-found', 'Treino não encontrado.');
    const remover = new Set(p.removerExerciseIds);
    const ficam = routine.exercicios.filter((e) => !remover.has(e.exerciseId));
    // O treino pode ter mudado depois da proposta: não duplica o que já está nele.
    const jaTem = new Set(ficam.map((e) => e.exerciseId));
    const exercicios = [...ficam, ...p.adicionar.filter((e) => !jaTem.has(e.exerciseId))];
    tx.update(routineRef, { exercicios, atualizadoEm: Date.now() });
    tx.update(msgRef, { propostaStatus: 'aplicada' });
  });
  return { ok: true };
});
