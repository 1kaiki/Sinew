import { httpsCallable } from 'firebase/functions';

import { DEMO, demoStore } from './demo';
import { functions } from './firebase';
import type { Cardapio, CoachProposal, DietPlan } from './types';

// Chamadas às Cloud Functions. A chave da IA fica só no servidor; o app
// nunca fala direto com a API do Claude.

const semServidor = () => Promise.reject(new Error('Modo demonstração: esta ação precisa do servidor.'));

/**
 * O SDK desiste de esperar em 70 s por padrão, mas a IA pode demorar mais
 * (as functions de IA têm até 300 s). Sem isso, o app mostraria erro
 * enquanto o servidor ainda está respondendo.
 */
const ESPERA_IA_MS = 300_000;

export interface CoachReply {
  texto: string;
  diagnostico?: string;
  fontes: string[];
  semEvidencia: boolean;
  proposta?: CoachProposal;
}

export async function askCoach(mensagem: string) {
  if (DEMO) return semServidor();
  const fn = httpsCallable<{ mensagem: string }, CoachReply>(functions, 'coachChat', { timeout: ESPERA_IA_MS });
  return (await fn({ mensagem })).data;
}

export async function applyProposal(messageId: string, acao: 'aplicar' | 'recusar' = 'aplicar') {
  if (DEMO) return semServidor();
  const fn = httpsCallable<{ messageId: string; acao: string }, { ok: boolean }>(functions, 'applyCoachProposal');
  return (await fn({ messageId, acao })).data;
}

export async function suggestMeals(plan: DietPlan) {
  if (DEMO) return semServidor();
  const fn = httpsCallable<{ plan: DietPlan }, { cardapio: Cardapio }>(functions, 'dietSuggest', { timeout: ESPERA_IA_MS });
  return (await fn({ plan })).data;
}

export async function createPairCode() {
  if (DEMO) return { codigo: '482913', expiraEm: Date.now() + 600000 };
  const fn = httpsCallable<void, { codigo: string; expiraEm: number }>(functions, 'createPairCode');
  return (await fn()).data;
}

/** Desliga um relógio pareado (o token dele para de valer). */
export async function unpairDevice(deviceId: string) {
  if (DEMO) return demoStore.remove('devices', deviceId);
  const fn = httpsCallable<{ deviceId: string }, { ok: boolean }>(functions, 'unpairDevice');
  return (await fn({ deviceId })).data;
}

/** Todos os dados do usuário, para a exportação (LGPD). */
export async function exportMyData() {
  if (DEMO) return semServidor();
  const fn = httpsCallable<void, Record<string, unknown>>(functions, 'exportMyData', { timeout: ESPERA_IA_MS });
  return (await fn()).data;
}

/** Apaga a conta e tudo dela no servidor. */
export async function deleteAccount() {
  if (DEMO) return semServidor();
  const fn = httpsCallable<void, { ok: boolean }>(functions, 'deleteAccount', { timeout: ESPERA_IA_MS });
  return (await fn()).data;
}
