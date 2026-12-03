import { sessionMinutes } from './stats';
import type { Session } from './types';

export function formatDuration(totalSeg: number) {
  const s = Math.max(0, Math.floor(totalSeg));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const mm = String(m).padStart(h ? 2 : 1, '0');
  const ss = String(sec).padStart(2, '0');
  return h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

export function formatKg(kg: number) {
  return `${Number.isInteger(kg) ? kg : kg.toFixed(1).replace('.', ',')} kg`;
}

/** Carga como foi anotada: "20 kg" ou "20 kg/lado". */
export function formatCarga(kg: number, porLado?: boolean) {
  return `${formatKg(kg)}${porLado ? '/lado' : ''}`;
}

export function formatVolume(kg: number) {
  return kg >= 1000 ? `${(kg / 1000).toFixed(1).replace('.', ',')} t` : `${Math.round(kg)} kg`;
}

const DIAS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

export function formatDate(ts: number) {
  const d = new Date(ts);
  return `${DIAS[d.getDay()]}, ${d.getDate()} ${MESES[d.getMonth()]}`;
}

export function totalSeries(e: { seriesPrep: number; seriesValidas: number }) {
  return e.seriesPrep + e.seriesValidas;
}

const DIAS_EXTENSO = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
const MESES_EXTENSO = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

export function dataExtenso(d: Date) {
  const dia = DIAS_EXTENSO[d.getDay()];
  return `${dia[0].toUpperCase()}${dia.slice(1)}, ${d.getDate()} de ${MESES_EXTENSO[d.getMonth()]}`;
}

/** Dia da semana relativo: "hoje", "ontem", "quinta" ou "quinta passada". */
export function diaRelativo(ts: number, hoje = new Date()) {
  const d = new Date(ts);
  const inicio = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const dias = Math.round((inicio(hoje) - inicio(d)) / 86400000);
  if (dias === 0) return 'hoje';
  if (dias === 1) return 'ontem';
  if (dias < 7) return DIAS_EXTENSO[d.getDay()];
  if (dias < 14) return `${DIAS_EXTENSO[d.getDay()]} passada`;
  return `${d.getDate()}/${d.getMonth() + 1}`;
}

/**
 * Duração esperada do treino: mediana das últimas vezes que o usuário fez
 * esse treino. Sem histórico, não mostra (não inventa um tempo).
 */
export function duracaoEsperada(routineId: string, sessions: Session[]) {
  const mins = sessions
    .filter((s) => s.routineId === routineId)
    .slice(0, 5)
    .map(sessionMinutes)
    .filter((m) => m > 0)
    .sort((a, b) => a - b);
  if (mins.length === 0) return null;
  return mins[Math.floor(mins.length / 2)];
}


/** "Quinta, 26 nov". */
export function dataCurta(ts: number) {
  const d = new Date(ts);
  const dia = DIAS_EXTENSO[d.getDay()];
  return `${dia[0].toUpperCase()}${dia.slice(1)}, ${d.getDate()} ${MESES[d.getMonth()]}`;
}

/** Texto sem acento, minúsculo e com hífens: "Lower 1" -> "lower-1". */
export function slug(s: string) {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

/** "agora", "há 5 min", "há 3 h", "há 2 dias". */
export function tempoDesde(ts: number, now = Date.now()) {
  const min = Math.max(0, Math.round((now - ts) / 60000));
  if (min < 1) return 'agora';
  if (min < 60) return `há ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `há ${h} h`;
  const d = Math.round(h / 24);
  return `há ${d} ${d === 1 ? 'dia' : 'dias'}`;
}

/** "15032008" -> "15/03/2008" enquanto digita. */
export function mascaraData(s: string) {
  const d = s.replace(/\D/g, '').slice(0, 8);
  if (d.length <= 2) return d;
  if (d.length <= 4) return `${d.slice(0, 2)}/${d.slice(2)}`;
  return `${d.slice(0, 2)}/${d.slice(2, 4)}/${d.slice(4)}`;
}

/** "15/03/2008" -> "2008-03-15", ou null se a data não existe. */
export function dataISO(s: string) {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(s);
  if (!m) return null;
  const [, dd, mm, aaaa] = m;
  const d = new Date(Number(aaaa), Number(mm) - 1, Number(dd));
  if (d.getFullYear() !== Number(aaaa) || d.getMonth() !== Number(mm) - 1 || d.getDate() !== Number(dd)) return null;
  if (d.getTime() > Date.now()) return null;
  return `${aaaa}-${mm}-${dd}`;
}

