import { cargaTotal, isoWeek } from './stats';
import type { Session } from './types';

// Números da semana (users/{uid}/stats/{semana}) a partir das sessões.
// A function recebe a sessão antes e depois da mudança e aplica a diferença:
// criar soma, apagar desconta, editar troca o antigo pelo novo.

export interface WeekDelta {
  seriesValidas: Record<string, number>;
  volumeKg: Record<string, number>;
  sessoes: number;
  minutos: number;
}

type SessionLike = Pick<Session, 'inicio' | 'fim' | 'sets'>;

function contribuicao(s: SessionLike): WeekDelta {
  const d: WeekDelta = { seriesValidas: {}, volumeKg: {}, sessoes: 1, minutos: Math.round((s.fim - s.inicio) / 60000) };
  for (const set of s.sets ?? []) {
    if (set.tipo === 'valida') d.seriesValidas[set.grupo] = (d.seriesValidas[set.grupo] ?? 0) + 1;
    d.volumeKg[set.grupo] = (d.volumeKg[set.grupo] ?? 0) + cargaTotal(set) * set.reps;
  }
  return d;
}

function somar(alvo: WeekDelta, d: WeekDelta, sinal: 1 | -1) {
  for (const [g, v] of Object.entries(d.seriesValidas)) alvo.seriesValidas[g] = (alvo.seriesValidas[g] ?? 0) + sinal * v;
  for (const [g, v] of Object.entries(d.volumeKg)) alvo.volumeKg[g] = (alvo.volumeKg[g] ?? 0) + sinal * v;
  alvo.sessoes += sinal * d.sessoes;
  alvo.minutos += sinal * d.minutos;
}

const vazio = (): WeekDelta => ({ seriesValidas: {}, volumeKg: {}, sessoes: 0, minutos: 0 });

/** Diferença por semana entre a sessão antiga e a nova (qualquer uma pode faltar). */
export function weeklyDeltas(antes?: SessionLike, depois?: SessionLike): Map<string, WeekDelta> {
  const out = new Map<string, WeekDelta>();
  const aplicar = (s: SessionLike | undefined, sinal: 1 | -1) => {
    if (!s || !Array.isArray(s.sets)) return;
    const semana = isoWeek(s.inicio);
    const d = out.get(semana) ?? vazio();
    somar(d, contribuicao(s), sinal);
    out.set(semana, d);
  };
  aplicar(antes, -1);
  aplicar(depois, 1);
  // Tira o que zerou (ex.: o relógio reenviou a mesma sessão).
  for (const [semana, d] of out) {
    for (const k of Object.keys(d.seriesValidas)) if (d.seriesValidas[k] === 0) delete d.seriesValidas[k];
    for (const k of Object.keys(d.volumeKg)) if (d.volumeKg[k] === 0) delete d.volumeKg[k];
    if (!Object.keys(d.seriesValidas).length && !Object.keys(d.volumeKg).length && d.sessoes === 0 && d.minutos === 0) out.delete(semana);
  }
  return out;
}
