import { httpsCallable } from 'firebase/functions';

import { functions } from './firebase';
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
  const fn = httpsCallable<{ mensagem: string }, CoachReply>(functions, 'coachChat');
  return (await fn({ mensagem })).data;
}

export async function applyProposal(messageId: string) {
  const fn = httpsCallable<{ messageId: string }, { ok: boolean }>(functions, 'applyCoachProposal');
  return (await fn({ messageId })).data;
}

export async function suggestMeals(plan: DietPlan) {
  const fn = httpsCallable<{ plan: DietPlan }, { cardapio: Cardapio }>(functions, 'dietSuggest');
  return (await fn({ plan })).data;
}

export async function createPairCode() {
  const fn = httpsCallable<void, { codigo: string; expiraEm: number }>(functions, 'createPairCode');
  return (await fn()).data;
}
