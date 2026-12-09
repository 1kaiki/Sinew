import { EXTRA } from './diet';
import type { FoodLogItem, ItemPadrao } from './types';

// Refeições do dia com padrão fixo:
// - Cada refeição pode ter um padrão (DietPlan.refeicoesPadrao, lido por padroesDoPlano) que aparece todo dia,
//   ainda sem contar.
// - "Comi" copia o padrão para o dia (se o dia ainda não tem itens daquela
//   refeição) e marca a refeição como concluída: só então ela conta.
// - Mudar uma refeição no dia (tirar ou pôr alimento) vale só para aquele dia.
// - Extras (refeicao -1) são o que foi comido fora das refeições; sempre contam.

export interface Dia {
  itens: FoodLogItem[];
  /** undefined = dia anotado antes das refeições marcáveis (tudo conta). */
  concluidas?: number[];
}

export interface RefeicaoDoDia {
  indice: number;
  /** O que aparece na refeição: os itens do dia ou, se não tem, o padrão. */
  itens: FoodLogItem[];
  /** Os itens mostrados são o padrão (ainda não foram para o dia). */
  doPadrao: boolean;
  concluida: boolean;
}

/** Refeições marcadas; num dia antigo, as que têm itens (era assim que contava). */
export function marcadas(dia: Dia) {
  if (dia.concluidas) return dia.concluidas;
  return [...new Set(dia.itens.map((i) => i.refeicao).filter((r) => r !== EXTRA))];
}

const comRefeicao = (itens: ItemPadrao[] | undefined, ri: number): FoodLogItem[] => (itens ?? []).map((i) => ({ ...i, refeicao: ri }));

export function refeicoesDoDia(dia: Dia, padroes: ItemPadrao[][] | undefined, n: number): RefeicaoDoDia[] {
  const feitas = new Set(marcadas(dia));
  return Array.from({ length: n }, (_, ri) => {
    const doDia = dia.itens.filter((i) => i.refeicao === ri);
    const usarPadrao = doDia.length === 0 && !!padroes?.[ri]?.length;
    return { indice: ri, itens: usarPadrao ? comRefeicao(padroes![ri], ri) : doDia, doPadrao: usarPadrao, concluida: feitas.has(ri) };
  });
}

export const extras = (dia: Dia) => dia.itens.filter((i) => i.refeicao === EXTRA);

/** Põe o padrão da refeição no dia, se o dia ainda não tem itens dela. */
function comPadrao(dia: Dia, padroes: ItemPadrao[][] | undefined, ri: number): FoodLogItem[] {
  if (dia.itens.some((i) => i.refeicao === ri)) return dia.itens;
  return [...dia.itens, ...comRefeicao(padroes?.[ri], ri)];
}

/** Marca ou desmarca a refeição como comida. */
export function marcar(dia: Dia, padroes: ItemPadrao[][] | undefined, ri: number, comi: boolean): Required<Dia> {
  const atuais = marcadas(dia).filter((r) => r !== ri);
  return { itens: comi ? comPadrao(dia, padroes, ri) : dia.itens, concluidas: comi ? [...atuais, ri].sort((a, b) => a - b) : atuais };
}

/** Adiciona um alimento à refeição (ou aos extras, ri = -1). Na refeição, parte do padrão. */
export function adicionar(dia: Dia, padroes: ItemPadrao[][] | undefined, ri: number, item: FoodLogItem): Required<Dia> {
  const base = ri === EXTRA ? dia.itens : comPadrao(dia, padroes, ri);
  return { itens: [...base, { ...item, refeicao: ri }], concluidas: marcadas(dia) };
}

/** Tira o k-ésimo item mostrado na refeição (ou nos extras). Na refeição, parte do padrão. */
export function remover(dia: Dia, padroes: ItemPadrao[][] | undefined, ri: number, k: number): Required<Dia> {
  const base = ri === EXTRA ? dia.itens : comPadrao(dia, padroes, ri);
  let n = -1;
  return {
    itens: base.filter((i) => (i.refeicao === ri ? ++n !== k : true)),
    concluidas: marcadas(dia),
  };
}

/** Troca os itens da refeição pelos de uma lista (ex.: o cardápio da IA). */
export function trocarRefeicao(dia: Dia, ri: number, itens: ItemPadrao[]): Required<Dia> {
  return { itens: [...dia.itens.filter((i) => i.refeicao !== ri), ...comRefeicao(itens, ri)], concluidas: marcadas(dia) };
}

/** Os itens da refeição como padrão (sem a refeição). */
export function comoPadrao(itens: FoodLogItem[]): ItemPadrao[] {
  return itens.map(({ refeicao: _r, ...resto }) => resto);
}

/** O padrão salvo é igual ao que está no dia? (para esconder "Salvar como padrão"). */
export function igualAoPadrao(itens: FoodLogItem[], padrao: ItemPadrao[] | undefined) {
  const a = comoPadrao(itens);
  const b = padrao ?? [];
  return a.length === b.length && a.every((x, k) => x.tacoId === b[k].tacoId && x.gramas === b[k].gramas);
}
