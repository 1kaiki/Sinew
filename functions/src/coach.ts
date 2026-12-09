import { FieldPath, getFirestore } from 'firebase-admin/firestore';
import { HttpsError, onCall } from 'firebase-functions/v2/https';

import { consumirLimite, devolverLimite, exigirAutorizacaoIA } from './limits';
import { ANTHROPIC_API_KEY, semCobranca, structured } from './ai';
import { EVIDENCE, EVIDENCE_IDS } from './data/evidence';
import { DIAS_CONSUMO, diaId, resumoDieta } from './dietContext';
import { ALL_GROUPS, EXERCISES, MUSCLE_LABEL } from './data/exercises';
import { normalizeProposal, type RawProposal } from './proposal';
import { exerciseProgress, MAX_REPS_FOR_1RM, relatorioTexto, seriesAlvo, setWeightFor, summarizeGroups, WEEKLY_SETS_REF } from './stats';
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
- Dieta: analise a seção DIETA dos dados (meta x consumo registrado, proteína em g/kg, peso) e relacione com o treino, sempre com ids da base. As metas de calorias e macros são da fórmula do app: não invente outros números de meta nem monte cardápio. Para mudar a meta, mande a pessoa à tela de Dieta (ajuste semanal, que ela aprova). Sem registro no diário, diga que falta dado em vez de supor. A seção também traz a água registrada e a meta de beber (efsa2010-agua, acsm2007-hidratacao), as refeições padrão, o que foi marcado como comido hoje e o que a pessoa comeu fora das refeições ("comi a mais"); use isso para responder sobre o dia dela (quanto falta, onde a proteína ficou baixa, quanto os extras pesam). Só conta o que foi marcado como comido.
- Os DADOS DO USUÁRIO trazem: perfil, cada treino com a carga e as reps de cada série, volume planejado e feito por músculo, últimos treinos, evolução de carga, medidas do corpo e a dieta completa. São os mesmos números que a pessoa vê nas telas; quando ela perguntar sobre um número do app, explique de onde ele vem com esses dados.
- ÚLTIMO TREINO traz cada série contra a meta. Quando a pessoa perguntar como foi o treino ou o que ajustar, use isso: séries válidas que passaram a meta em 2 reps ou mais pedem aumento de carga na próxima (acsm2009-progressao); séries abaixo da meta em carga ou reps pedem manter a carga ou rever descanso e sono, sem inventar números. Mudança no treino só como proposta.
- Respostas curtas: "texto" com no máximo 5 frases.

BASE DE EVIDÊNCIAS
${BASE}

BIBLIOTECA DE EXERCÍCIOS (id | nome | grupo)
${EXERCISES.map((e) => `${e.id} | ${e.nome} | ${e.grupo}`).join('\n')}`;
// A biblioteca fica no system (igual em toda chamada, entra no cache) e não no
// contexto do usuário: são mais de 200 exercícios.

const DIA_MS = 86400000;
const fmtKg = (n: number) => String(Math.round(n * 10) / 10).replace('.', ',');

/** Idade em anos a partir de AAAA-MM-DD. */
function idade(nascimento: string | undefined, agora: number) {
  if (!nascimento) return null;
  const n = new Date(`${nascimento}T12:00:00Z`);
  if (Number.isNaN(n.getTime())) return null;
  const a = new Date(agora);
  let anos = a.getUTCFullYear() - n.getUTCFullYear();
  if (a.getUTCMonth() < n.getUTCMonth() || (a.getUTCMonth() === n.getUTCMonth() && a.getUTCDate() < n.getUTCDate())) anos--;
  return anos;
}

/**
 * Séries válidas por semana que cada grupo recebe se a pessoa fizer os treinos
 * salvos: cada treino é feito diasPorSemana / N vezes. Secundário conta 0,5
 * (pelland2026-volume), igual às telas Corpo e Montar treino.
 */
export function volumePlanejado(routines: Routine[], diasPorSemana: number) {
  const vezes = routines.length ? diasPorSemana / routines.length : 0;
  return ALL_GROUPS.map((grupo) => ({
    grupo,
    series: routines.reduce((a, r) => a + r.exercicios.reduce((b, e) => b + e.seriesValidas * setWeightFor({ exerciseId: e.exerciseId, grupo: e.grupo }, grupo), 0), 0) * vezes,
  })).filter((g) => g.series > 0);
}

export function contexto(profile: Profile | undefined, routines: Routine[], sessions: Session[], dieta: string, medidas: BodyMetric[] = [], agora = Date.now()) {
  const grupos = summarizeGroups(sessions, 8, agora)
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
  // Cada exercício com a meta de cada série (aquecimento e válidas), como no editor.
  const treinos = routines
    .map(
      (r) =>
        `[${r.id}] ${r.nome}:\n` +
        r.exercicios
          .map((e) => {
            const metas = seriesAlvo(e)
              .map((m) => `${m.tipo === 'prep' ? 'aq' : 'v'} ${fmtKg(m.cargaKg)}kg×${m.reps}`)
              .join(', ');
            return `  - ${e.nome} (${e.exerciseId}, ${e.grupo}${e.cargaPorLado ? ', carga por lado' : ''}): ${metas}; descanso ${e.descansoPrepSeg}s/${e.descansoValidaSeg}s${e.nota ? `; obs: ${e.nota}` : ''}`;
          })
          .join('\n'),
    )
    .join('\n');
  const dias = profile?.diasPorSemana || routines.length;
  const plano = volumePlanejado(routines, dias)
    .map((g) => `${MUSCLE_LABEL[g.grupo]}: ${g.series.toFixed(1)}`)
    .join('; ');
  const recentes = [...sessions]
    .sort((a, b) => b.inicio - a.inicio)
    .slice(0, 8)
    .map((x) => {
      const validas = x.sets.filter((z) => z.tipo === 'valida').length;
      const min = Math.round((x.fim - x.inicio) / 60000);
      return `${new Date(x.inicio - 3 * 3600000).toISOString().slice(0, 10)}: ${x.routineNome}, ${validas} séries válidas, ${min} min${x.origem === 'relogio' ? ', pelo relógio' : ''}`;
    })
    .join('\n');
  const ultima = sessions.reduce((m, x) => Math.max(m, x.inicio), 0);
  const maisRecente = [...sessions].sort((a, b) => b.inicio - a.inicio)[0];
  const ultimoTreino = maisRecente ? relatorioTexto(maisRecente, sessions) : '';
  const med = [...medidas].sort((a, b) => a.data - b.data);
  const linhaMedida = (campo: 'pesoKg' | 'cinturaCm' | 'bracoCm', nome: string, un: string) => {
    const xs = med.filter((m) => typeof m[campo] === 'number');
    if (!xs.length) return '';
    const a = xs[0][campo] as number;
    const b = xs[xs.length - 1][campo] as number;
    return xs.length > 1 ? `${nome} ${fmtKg(a)} → ${fmtKg(b)} ${un} (${xs.length} medições)` : `${nome} ${fmtKg(b)} ${un}`;
  };
  const medidasTxt = [linhaMedida('pesoKg', 'peso', 'kg'), linhaMedida('cinturaCm', 'cintura', 'cm'), linhaMedida('bracoCm', 'braço', 'cm')].filter(Boolean).join('; ');
  const anos = idade(profile?.nascimento, agora);

  return `PERFIL
${profile ? `${profile.sexo}${anos !== null ? `, ${anos} anos` : ''}, ${profile.alturaCm} cm, ${profile.pesoKg} kg, nível ${profile.nivel}, objetivo ${profile.objetivo}, ${profile.diasPorSemana} dias/semana` : 'sem perfil'}

TREINOS ATUAIS (meta de cada série: aq = aquecimento, v = válida)
${treinos || 'nenhum'}

VOLUME PLANEJADO (séries válidas/semana por grupo se seguir os treinos salvos; faixa ${WEEKLY_SETS_REF.min} a ${WEEKLY_SETS_REF.max})
${plano || 'sem treinos'}

ÚLTIMAS 8 SEMANAS POR GRUPO, FEITO (${sessions.length} sessões${ultima ? `, último treino há ${Math.floor((agora - ultima) / DIA_MS)} dias` : ''})
${grupos}

ÚLTIMOS TREINOS
${recentes || 'nenhum'}

ÚLTIMO TREINO, SÉRIE POR SÉRIE (aq = aquecimento, v = válida; status contra a meta: acima, abaixo, meta, misto)
${ultimoTreino || 'nenhum'}

EVOLUÇÃO DE CARGA (melhor série válida por sessão)
${progresso || 'sem dados'}

MEDIDAS DO CORPO (últimos 90 dias)
${medidasTxt || 'sem medições'}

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

  await exigirAutorizacaoIA(uid);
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
      user.collection('bodyMetrics').where('data', '>=', agora - 90 * 86400000).get(),
    ]);
    profile = profileSnap.data() as Profile | undefined;
    routines = routinesSnap.docs.map((d) => ({ id: d.id, ...d.data() }) as Routine);
    const sessions = sessionsSnap.docs.map((d) => ({ id: d.id, ...d.data() }) as Session);
    const historico = historicoSnap.docs.map((d) => d.data() as CoachMessage).reverse();
    const medidas = pesoSnap.docs.map((d) => ({ id: d.id, ...d.data() }) as BodyMetric);
    const dieta = resumoDieta(
      dietSnap.data() as DietPlan | undefined,
      foodSnap.docs.map((d) => ({ id: d.id, ...d.data() }) as FoodLogDay),
      medidas,
      agora,
    );

    out = await structured<CoachOutput & { proposta?: RawProposal }>({
      system: SYSTEM,
      schema: SCHEMA,
      messages: [
        { role: 'user', content: `CONTEXTO DO USUÁRIO\n${contexto(profile, routines, sessions, dieta, medidas, agora)}` },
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
