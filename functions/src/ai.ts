import Anthropic from '@anthropic-ai/sdk';
import { defineSecret, defineString } from 'firebase-functions/params';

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
 * Pede uma resposta estruturada: o modelo é obrigado a chamar a ferramenta
 * `name`, então o resultado sempre vem como JSON no formato do schema.
 */
export async function structured<T>(opts: {
  system: string;
  messages: Anthropic.MessageParam[];
  name: string;
  description: string;
  schema: Anthropic.Tool.InputSchema;
  maxTokens?: number;
}): Promise<T> {
  const res = await ai().messages.create({
    model: ANTHROPIC_MODEL.value(),
    max_tokens: opts.maxTokens ?? 2000,
    system: opts.system,
    messages: opts.messages,
    tools: [{ name: opts.name, description: opts.description, input_schema: opts.schema }],
    tool_choice: { type: 'tool', name: opts.name },
  });
  const block = res.content.find((b) => b.type === 'tool_use');
  if (!block || block.type !== 'tool_use') throw new Error('A IA não retornou uma resposta estruturada.');
  return block.input as T;
}

export async function text(opts: { system: string; prompt: string; maxTokens?: number }) {
  const res = await ai().messages.create({
    model: ANTHROPIC_MODEL.value(),
    max_tokens: opts.maxTokens ?? 1500,
    system: opts.system,
    messages: [{ role: 'user', content: opts.prompt }],
  });
  return res.content
    .filter((b) => b.type === 'text')
    .map((b) => (b.type === 'text' ? b.text : ''))
    .join('\n')
    .trim();
}
