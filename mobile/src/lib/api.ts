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

/**
 * Chama uma Cloud Function e troca os erros genéricos do Firebase por uma
 * frase que dá pra entender. Os erros que o próprio backend manda (limite do
 * dia, IA ocupada etc.) já vêm em português e passam como estão.
 */
async function chamar<I, O>(nome: string, dados: I, opcoes?: { timeout?: number }): Promise<O> {
  try {
    return (await httpsCallable<I, O>(functions, nome, opcoes)(dados)).data;
  } catch (e) {
    throw new Error(traduzir(e));
  }
}

function traduzir(e: unknown) {
  const code = String((e as { code?: string })?.code ?? '');
  const msg = String((e as Error)?.message ?? e);
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return 'Sem internet agora. Tente de novo quando a conexão voltar.';
  // "internal" sem detalhe, "not-found" ou "unavailable": o servidor não
  // respondeu (functions ainda não publicadas, fora do ar ou sem conexão).
  const semDetalhe = /^internal/i.test(msg) || msg === code.replace('functions/', '');
  if (code === 'functions/not-found' || code === 'functions/unavailable' || (code === 'functions/internal' && semDetalhe)) {
    return 'O servidor do Sinew não respondeu. Coach, cardápio, relógio e exportar/apagar conta precisam das Cloud Functions publicadas (plano Blaze).';
  }
  if (code === 'functions/deadline-exceeded') return 'Demorou demais para responder. Tente de novo.';
  if (code === 'functions/unauthenticated') return 'Sua sessão expirou. Saia e entre de novo.';
  return msg;
}

export interface CoachReply {
  texto: string;
  diagnostico?: string;
  fontes: string[];
  semEvidencia: boolean;
  proposta?: CoachProposal;
}

export async function askCoach(mensagem: string) {
  if (DEMO) return semServidor();
  return chamar<{ mensagem: string }, CoachReply>('coachChat', { mensagem }, { timeout: ESPERA_IA_MS });
}

export async function applyProposal(messageId: string, acao: 'aplicar' | 'recusar' = 'aplicar') {
  if (DEMO) return semServidor();
  return chamar<{ messageId: string; acao: string }, { ok: boolean }>('applyCoachProposal', { messageId, acao });
}

export async function suggestMeals(plan: DietPlan) {
  if (DEMO) return semServidor();
  return chamar<{ plan: DietPlan }, { cardapio: Cardapio }>('dietSuggest', { plan }, { timeout: ESPERA_IA_MS });
}

export async function createPairCode() {
  if (DEMO) return { codigo: '482913', expiraEm: Date.now() + 600000 };
  return chamar<void, { codigo: string; expiraEm: number }>('createPairCode', undefined);
}

/** Desliga um relógio pareado (o token dele para de valer). */
export async function unpairDevice(deviceId: string) {
  if (DEMO) return demoStore.remove('devices', deviceId);
  return chamar<{ deviceId: string }, { ok: boolean }>('unpairDevice', { deviceId });
}

/** Todos os dados do usuário, para a exportação (LGPD). */
export async function exportMyData() {
  if (DEMO) return semServidor();
  return chamar<void, Record<string, unknown>>('exportMyData', undefined, { timeout: ESPERA_IA_MS });
}

/** Apaga a conta e tudo dela no servidor. */
export async function deleteAccount() {
  if (DEMO) return semServidor();
  return chamar<void, { ok: boolean }>('deleteAccount', undefined, { timeout: ESPERA_IA_MS });
}
