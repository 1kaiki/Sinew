import { httpsCallable } from 'firebase/functions';

import { DEMO } from './demo';
import { functions } from './firebase';

const semServidor = () => Promise.reject(new Error('Modo demonstração: esta ação precisa do servidor.'));
import type { Cardapio, CoachProposal, DietPlan } from './types';

// Chamadas às Cloud Functions. A chave da IA fica só no servidor; o app
// nunca fala direto com a API do Claude.

export interface CoachReply {
  texto: string;
  diagnostico?: string;
  fontes: string[];
  semEvidencia: boolean;
  proposta?: CoachProposal;
}

export async function askCoach(mensagem: string) {
  if (DEMO) return semServidor();
  const fn = httpsCallable<{ mensagem: string }, CoachReply>(functions, 'coachChat');
  return (await fn({ mensagem })).data;
}

export async function applyProposal(messageId: string, acao: 'aplicar' | 'recusar' = 'aplicar') {
  if (DEMO) return semServidor();
  const fn = httpsCallable<{ messageId: string; acao: string }, { ok: boolean }>(functions, 'applyCoachProposal');
  return (await fn({ messageId, acao })).data;
}

export async function suggestMeals(plan: DietPlan) {
  if (DEMO) return semServidor();
  const fn = httpsCallable<{ plan: DietPlan }, { cardapio: Cardapio }>(functions, 'dietSuggest');
  return (await fn({ plan })).data;
}

export async function createPairCode() {
  if (DEMO) return { codigo: '482913', expiraEm: Date.now() + 600000 };
  const fn = httpsCallable<void, { codigo: string; expiraEm: number }>(functions, 'createPairCode');
  return (await fn()).data;
}

/** Todos os dados do usuário, para a exportação (LGPD). */
export async function exportMyData() {
  if (DEMO) return semServidor();
  const fn = httpsCallable<void, Record<string, unknown>>(functions, 'exportMyData');
  return (await fn()).data;
}

/** Apaga a conta e tudo dela no servidor. */
export async function deleteAccount() {
  if (DEMO) return semServidor();
  const fn = httpsCallable<void, { ok: boolean }>(functions, 'deleteAccount');
  return (await fn()).data;
}
