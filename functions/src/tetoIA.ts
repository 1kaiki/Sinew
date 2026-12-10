// Regras do teto diário global da IA (limits.ts). Arquivo separado e sem
// firebase-admin, para os testes carregarem rápido.

/** Teto diário de chamadas somando as contas. REGRA DO APP. */
export const TETO_GLOBAL = {
  antigas: { coach: 300, dieta: 60 },
  novas: { coach: 100, dieta: 20 },
} as const;
/** A partir de quantos dias a conta sai do teto das novas. REGRA DO APP. */
export const DIAS_CONTA_NOVA = 7;

export const grupoDaConta = (criadaEm: number, now = Date.now()) =>
  now - criadaEm < DIAS_CONTA_NOVA * 86400000 ? ('novas' as const) : ('antigas' as const);
