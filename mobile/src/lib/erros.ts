// Erros das Cloud Functions em frases que dá pra entender. Os erros que o
// próprio backend manda (limite do dia, IA ocupada etc.) já vêm em português
// e passam como estão.

export function traduzir(e: unknown) {
  // O SDK manda o código como "functions/internal" ou só "internal",
  // conforme a versão; a mensagem pode vir como "internal" ou "internal [0]".
  const code = String((e as { code?: string })?.code ?? '').replace(/^functions\//, '');
  const msg = String((e as Error)?.message ?? e).trim();
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return 'Sem internet agora. Essa parte precisa de conexão; o resto do app funciona normal.';
  // Sem detalhe do servidor: as functions ainda não foram publicadas, estão
  // fora do ar ou a conexão caiu no meio.
  const semDetalhe = /^(internal|not-found|unavailable)(\s*\[\d+\])?$/i.test(msg) || msg === code || msg === '';
  if (code === 'not-found' || code === 'unavailable' || (code === 'internal' && semDetalhe) || (!code && semDetalhe)) {
    return 'O servidor do Sinew ainda não está no ar, então isso não funciona por enquanto. Tente de novo mais tarde.';
  }
  if (code === 'deadline-exceeded') return 'Demorou demais para responder. Tente de novo.';
  if (code === 'unauthenticated') return 'Sua sessão expirou. Saia e entre de novo.';
  return msg;
}
