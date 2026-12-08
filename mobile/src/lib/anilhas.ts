import { findExercise } from '@/data/exercises';
import type { Equipamento } from './types';

// Como pôr a carga no equipamento: as anilhas de cada lado da barra, o par de
// halteres, o pino da máquina. REGRA DO APP: são contas de montagem, não
// recomendação de treino.

/** Anilhas de um jogo olímpico comum em academia, da maior para a menor. */
export const ANILHAS_KG = [25, 20, 15, 10, 5, 2.5, 1.25];
/** Barra olímpica padrão. */
export const BARRA_KG = 20;

export type Montagem =
  | { tipo: 'barra'; barraKg: number; lado: number[]; sobra: number; soBarra: boolean }
  | { tipo: 'halter'; kg: number }
  | { tipo: 'maquina'; kg: number }
  | { tipo: 'corpo'; extraKg: number; lado: number[] }
  | { tipo: 'simples'; kg: number };

/** Anilhas para um lado, das maiores para as menores; o que não fecha vira sobra. */
export function anilhasDoLado(kg: number) {
  const lado: number[] = [];
  let resto = Math.round(kg * 100) / 100;
  for (const a of ANILHAS_KG) {
    while (resto + 1e-9 >= a) {
      lado.push(a);
      resto = Math.round((resto - a) * 100) / 100;
    }
  }
  return { lado, sobra: resto };
}

/**
 * Montagem da carga anotada. Barra: carga total (ou por lado) menos a barra
 * de 20 kg, dividida pelos dois lados. Smith: o peso da barra muda de uma
 * máquina para outra, então a carga anotada é só das anilhas.
 */
export function montagem(exerciseId: string, cargaKg: number, porLado = false, equipamento?: Equipamento): Montagem {
  const eq = equipamento ?? findExercise(exerciseId)?.equipamento;
  if (eq === 'barra' || eq === 'smith') {
    const barraKg = eq === 'barra' && !porLado ? BARRA_KG : 0;
    const porCada = porLado ? cargaKg : Math.max(0, (cargaKg - barraKg) / 2);
    const { lado, sobra } = anilhasDoLado(porCada);
    return { tipo: 'barra', barraKg: eq === 'barra' ? BARRA_KG : 0, lado, sobra, soBarra: eq === 'barra' && !porLado && cargaKg <= BARRA_KG };
  }
  if (eq === 'halter') return { tipo: 'halter', kg: cargaKg };
  if (eq === 'maquina' || eq === 'polia') return { tipo: 'maquina', kg: cargaKg };
  if (eq === 'peso-corporal') return { tipo: 'corpo', extraKg: cargaKg, lado: anilhasDoLado(cargaKg).lado };
  return { tipo: 'simples', kg: cargaKg };
}

const kgTxt = (n: number) => (Number.isInteger(n) ? String(n) : n.toLocaleString('pt-BR'));

/** "2 de 20 e 1 de 10", agrupando as iguais. */
export function textoAnilhas(lado: number[]) {
  const n = new Map<number, number>();
  for (const a of lado) n.set(a, (n.get(a) ?? 0) + 1);
  const partes = [...n.entries()].map(([kg, q]) => `${q} de ${kgTxt(kg)}`);
  return partes.length <= 1 ? (partes[0] ?? '') : `${partes.slice(0, -1).join(', ')} e ${partes[partes.length - 1]}`;
}

/** A frase do que fazer, embaixo do número. */
export function fraseMontagem(m: Montagem) {
  switch (m.tipo) {
    case 'barra':
      if (m.soBarra) return 'Só a barra';
      if (!m.lado.length) return 'Sem anilhas';
      return `Cada lado: ${textoAnilhas(m.lado)}${m.sobra > 0 ? ` (faltam ${kgTxt(m.sobra)} kg por lado)` : ''}`;
    case 'halter':
      return `Pegue o par de ${kgTxt(m.kg)} kg`;
    case 'maquina':
      return `Pino em ${kgTxt(m.kg)} kg`;
    case 'corpo':
      return m.extraKg > 0 ? `${textoAnilhas(m.lado)} no cinto` : 'Só o peso do corpo';
    default:
      return '';
  }
}
