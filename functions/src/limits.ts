import { FieldValue, getFirestore, type DocumentReference } from 'firebase-admin/firestore';
import { getAuth } from 'firebase-admin/auth';
import { HttpsError } from 'firebase-functions/v2/https';

// Limite diário de chamadas à IA por conta, para controlar o custo da API.
// O contador fica em users/{uid}/limits/{AAAA-MM-DD} e sobe numa transação,
// então duas chamadas ao mesmo tempo não passam do limite.
//
// Há também um teto do dia somando as contas (limitsGlobal/{dia}, só o backend
// lê e escreve): qualquer um pode criar conta, então sem ele alguém com várias
// contas gastaria a chave da Anthropic à vontade. Contas novas (menos de 7 dias,
// pela data de criação do login, que o usuário não consegue mudar) têm um teto
// separado: quem criar várias contas para esgotar o teto só trava as novas, e
// quem já usa o app continua funcionando.

/** Teto diário de chamadas somando as contas. REGRA DO APP. */
export const TETO_GLOBAL = {
  antigas: { coach: 300, dieta: 60 },
  novas: { coach: 100, dieta: 20 },
} as const;
/** A partir de quantos dias a conta sai do teto das novas. REGRA DO APP. */
export const DIAS_CONTA_NOVA = 7;

export const grupoDaConta = (criadaEm: number, now = Date.now()) =>
  now - criadaEm < DIAS_CONTA_NOVA * 86400000 ? ('novas' as const) : ('antigas' as const);

async function grupoDoUsuario(uid: string, now: number) {
  try {
    const criada = Date.parse((await getAuth().getUser(uid)).metadata.creationTime);
    return grupoDaConta(Number.isFinite(criada) ? criada : now, now);
  } catch {
    return 'novas' as const;
  }
}

/** Dia no horário de Brasília (UTC-3, sem horário de verão desde 2019). */
export function diaBrasil(now = Date.now()) {
  return new Date(now - 3 * 3600 * 1000).toISOString().slice(0, 10);
}

export async function consumirLimite(uid: string, tipo: 'coach' | 'dieta', limite: number, now = Date.now()) {
  const db = getFirestore();
  const ref = db.collection('users').doc(uid).collection('limits').doc(diaBrasil(now));
  const grupo = await grupoDoUsuario(uid, now);
  const global = db.collection('limitsGlobal').doc(diaBrasil(now));
  const campo = `${grupo}_${tipo}`;
  await db.runTransaction(async (tx) => {
    const [meu, todos] = await Promise.all([tx.get(ref), tx.get(global)]);
    const atual = (meu.data()?.[tipo] as number | undefined) ?? 0;
    if (atual >= limite) {
      throw new HttpsError('resource-exhausted', `Limite de ${limite} por dia atingido. Volta amanhã.`);
    }
    if (((todos.data()?.[campo] as number | undefined) ?? 0) >= TETO_GLOBAL[grupo][tipo]) {
      throw new HttpsError('resource-exhausted', 'A IA do Sinew atingiu o limite de hoje. Volta amanhã.');
    }
    tx.set(ref, { [tipo]: atual + 1 }, { merge: true });
    tx.set(global, { [campo]: FieldValue.increment(1) }, { merge: true });
  });
  return { ref, campo };
}

/** O usuário precisa ter autorizado o envio dos dados para a IA (perfil.iaAutorizadaEm). */
export async function exigirAutorizacaoIA(uid: string) {
  const perfil = (await getFirestore().collection('users').doc(uid).get()).data();
  if (!perfil?.iaAutorizadaEm) {
    throw new HttpsError('failed-precondition', 'Autorize o uso da IA para continuar (Perfil > Conta e privacidade).');
  }
}

/**
 * Devolve o uso quando a IA falhou: o usuário não perde uma pergunta do dia
 * por erro do servidor. Recebe a ref do dia em que o uso foi contado.
 */
export async function devolverLimite({ ref, campo }: { ref: DocumentReference; campo: string }, tipo: 'coach' | 'dieta') {
  try {
    await ref.set({ [tipo]: FieldValue.increment(-1) }, { merge: true });
    // O documento do dia tem o mesmo id no contador da conta e no global.
    await getFirestore().collection('limitsGlobal').doc(ref.id).set({ [campo]: FieldValue.increment(-1) }, { merge: true });
  } catch (e) {
    console.error('Não deu pra devolver o limite', e);
  }
}
