import Anthropic from '@anthropic-ai/sdk';
import { defineSecret, defineString } from 'firebase-functions/params';
import { HttpsError } from 'firebase-functions/v2/https';

// A chave fica no Secret Manager do Firebase:
//   firebase functions:secrets:set ANTHROPIC_API_KEY
// O modelo pode ser trocado sem mexer no código (arquivo .env das functions).
export const ANTHROPIC_API_KEY = defineSecret('ANTHROPIC_API_KEY');
export const ANTHROPIC_MODEL = defineString('ANTHROPIC_MODEL', { default: 'claude-sonnet-5-5' });

let client: Anthropic | null = null;

export function ai() {
  if (!client) client = new Anthropic({ apiKey: ANTHROPIC_API_KEY.value() });
  return client;
}

/**
 * Erros em que a API não respondeu (conexão, chave, limite, pedido recusado
 * antes de gerar). Só nesses casos nada foi cobrado, então só neles o uso do
 * limite diário volta. Se a IA respondeu (mesmo recusando, cortando ou com
 * formato errado), a chamada foi paga e conta no limite: senão daria para
 * repetir sem gastar o limite.
 */
const SEM_COBRANCA = new WeakSet<object>();

/** true se o erro aconteceu antes de a API gerar qualquer coisa (nada cobrado). */
export function semCobranca(e: unknown): boolean {
  return typeof e === 'object' && e !== null && SEM_COBRANCA.has(e);
}

/** Schema JSON aceito pela saída estruturada da API. */
export type JsonSchema = Record<string, unknown>;

/**
 * Pede uma resposta em JSON no formato do schema (saída estruturada da API).
 *
 * Por que não "forçar uma ferramenta": os modelos atuais (Sonnet 5.5, Opus 5.5)
 * recusam tool_choice forçado com erro 400. A saída estruturada garante o
 * formato do mesmo jeito.
 *
 * - O system vai com cache_control: a base de evidências e a lista da TACO são
 *   iguais em toda chamada, então depois da primeira elas saem bem mais baratas.
 * - fallbacks "default": se o modelo recusar por política, a própria API tenta
 *   de novo num modelo reserva dentro da mesma chamada.
 * - O schema não pode ter minimum/maximum/minItems (a API não aceita); esses
 *   limites são conferidos no código de quem chama.
 */
export async function structured<T>(opts: {
  system: string;
  messages: Anthropic.Beta.BetaMessageParam[];
  schema: JsonSchema;
  maxTokens?: number;
}): Promise<T> {
  let res: Anthropic.Beta.BetaMessage;
  try {
    res = await ai().beta.messages.create({
      model: ANTHROPIC_MODEL.value(),
      // Folga para o raciocínio do modelo, que conta dentro de max_tokens.
      max_tokens: opts.maxTokens ?? 16000,
      system: [{ type: 'text', text: opts.system, cache_control: { type: 'ephemeral' } }],
      messages: opts.messages,
      output_config: { format: { type: 'json_schema', schema: opts.schema } },
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
    });
  } catch (e) {
    const erro = traduzErro(e);
    SEM_COBRANCA.add(erro);
    throw erro;
  }
  if (res.stop_reason === 'refusal') {
    throw new HttpsError('failed-precondition', 'A IA não quis responder essa. Tente perguntar de outro jeito.');
  }
  if (res.stop_reason === 'max_tokens') {
    throw new HttpsError('internal', 'A resposta da IA veio cortada. Tente de novo.');
  }
  const texto = res.content
    .filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === 'text')
    .map((b) => b.text)
    .join('');
  try {
    return JSON.parse(texto) as T;
  } catch {
    throw new HttpsError('internal', 'A IA respondeu num formato inesperado. Tente de novo.');
  }
}

/** Erro da API → mensagem que o app consegue mostrar. Detalhes vão para o log. */
function traduzErro(e: unknown): HttpsError {
  console.error('Erro na API da Anthropic', e);
  if (e instanceof Anthropic.AuthenticationError) {
    return new HttpsError('failed-precondition', 'Chave da IA inválida no servidor (ANTHROPIC_API_KEY).');
  }
  if (e instanceof Anthropic.RateLimitError) {
    return new HttpsError('resource-exhausted', 'A IA está ocupada agora. Tente em um minuto.');
  }
  if (e instanceof Anthropic.BadRequestError) {
    // Crédito acabando na conta da Anthropic também chega como 400.
    return new HttpsError('internal', 'A IA recusou o pedido (crédito da API acabou ou pedido inválido). Veja os logs das functions.');
  }
  if (e instanceof Anthropic.APIConnectionError) {
    return new HttpsError('unavailable', 'Sem conexão com a IA. Tente de novo.');
  }
  return new HttpsError('unavailable', 'A IA não respondeu. Tente de novo.');
}
