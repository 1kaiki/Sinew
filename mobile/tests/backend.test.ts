import { describe, expect, it } from 'vitest';

import { normalizeProposal } from '../../functions/src/proposal';
import type { Routine, Session, SessionSet } from '../../functions/src/types';
import { weeklyDeltas } from '../../functions/src/weekly';

// Regras do backend que não dependem do Firebase: os números da semana
// (onSessionWritten) e a proposta do coach (coachChat / applyCoachProposal).

const DIA = Date.UTC(2026, 10, 25, 15); // quarta, semana 2026-W48

const serie = (grupo: string, tipo: 'prep' | 'valida', cargaKg = 50, reps = 10): SessionSet => ({
  exerciseId: 'x',
  nome: 'x',
  grupo: grupo as SessionSet['grupo'],
  tipo,
  cargaKg,
  reps,
  inicio: DIA,
  fim: DIA + 30000,
  descansoSeg: 60,
});

const sessao = (sets: SessionSet[], inicio = DIA): Omit<Session, 'id'> =>
  ({ routineId: 'r', routineNome: 'R', inicio, fim: inicio + 3600000, origem: 'celular', sets }) as Omit<Session, 'id'>;

describe('weeklyDeltas (números da semana)', () => {
  it('criar soma séries válidas, volume, sessão e minutos', () => {
    const d = weeklyDeltas(undefined, sessao([serie('peito', 'prep', 20, 12), serie('peito', 'valida'), serie('peito', 'valida')]));
    expect([...d.keys()]).toEqual(['2026-W48']);
    const w = d.get('2026-W48')!;
    expect(w.seriesValidas).toEqual({ peito: 2 });
    expect(w.volumeKg).toEqual({ peito: 20 * 12 + 500 + 500 });
    expect(w.sessoes).toBe(1);
    expect(w.minutos).toBe(60);
  });

  it('apagar desconta tudo que a sessão tinha somado', () => {
    const w = weeklyDeltas(sessao([serie('costas', 'valida')]), undefined).get('2026-W48')!;
    expect(w.seriesValidas).toEqual({ costas: -1 });
    expect(w.sessoes).toBe(-1);
    expect(w.minutos).toBe(-60);
  });

  it('reenviar a mesma sessão (relógio) não muda nada', () => {
    const s = sessao([serie('peito', 'valida')]);
    expect(weeklyDeltas(s, s).size).toBe(0);
  });

  it('editar troca o antigo pelo novo', () => {
    const w = weeklyDeltas(sessao([serie('peito', 'valida')]), sessao([serie('peito', 'valida'), serie('triceps', 'valida')])).get('2026-W48')!;
    expect(w.seriesValidas).toEqual({ triceps: 1 });
    expect(w.sessoes).toBe(0);
  });

  it('mudar a data de semana tira de uma e põe na outra', () => {
    const d = weeklyDeltas(sessao([serie('peito', 'valida')]), sessao([serie('peito', 'valida')], DIA + 7 * 86400000));
    expect(d.get('2026-W48')!.seriesValidas).toEqual({ peito: -1 });
    expect(d.get('2026-W49')!.seriesValidas).toEqual({ peito: 1 });
  });
});

describe('normalizeProposal (proposta do coach)', () => {
  const treino: Routine = {
    id: 'upper',
    nome: 'Upper',
    ordem: 0,
    exercicios: [
      { exerciseId: 'supino-reto-maquina', nome: 'Supino reto máquina', grupo: 'peito', seriesPrep: 1, seriesValidas: 3, descansoPrepSeg: 60, descansoValidaSeg: 120, cargaAlvoKg: 60, repsAlvo: 8 },
    ],
  } as Routine;
  const fontes = ['schoenfeld2017-volume'];

  it('usa o descanso que o usuário escolheu em Ajustes', () => {
    const p = normalizeProposal(
      { routineId: 'upper', adicionar: [{ exerciseId: 'crucifixo-maquina', seriesPrep: 0, seriesValidas: 3, repsAlvo: 12 }], removerExerciseIds: [], motivo: 'm', fontes },
      [treino],
      { descansoPrepSeg: 45, descansoValidaSeg: 150 },
    )!;
    expect(p.adicionar[0]).toMatchObject({ exerciseId: 'crucifixo-maquina', descansoPrepSeg: 45, descansoValidaSeg: 150, cargaAlvoKg: 0 });
  });

  it('sem ajustes salvos, usa os mesmos padrões do editor (60 s e 120 s)', () => {
    const p = normalizeProposal(
      { routineId: 'upper', adicionar: [{ exerciseId: 'crucifixo-maquina', seriesPrep: 1, seriesValidas: 2, repsAlvo: 12 }], removerExerciseIds: [], motivo: 'm', fontes },
      [treino],
    )!;
    expect(p.adicionar[0]).toMatchObject({ descansoPrepSeg: 60, descansoValidaSeg: 120 });
  });

  it('não adiciona exercício que já está no treino', () => {
    const p = normalizeProposal(
      {
        routineId: 'upper',
        adicionar: [
          { exerciseId: 'supino-reto-maquina', seriesPrep: 1, seriesValidas: 3, repsAlvo: 8 },
          { exerciseId: 'crucifixo-maquina', seriesPrep: 1, seriesValidas: 3, repsAlvo: 12 },
          { exerciseId: 'crucifixo-maquina', seriesPrep: 1, seriesValidas: 3, repsAlvo: 12 },
        ],
        removerExerciseIds: [],
        motivo: 'm',
        fontes,
      },
      [treino],
    )!;
    expect(p.adicionar.map((e) => e.exerciseId)).toEqual(['crucifixo-maquina']);
  });

  it('trocar um exercício por ele mesmo (remover e adicionar) é permitido', () => {
    const p = normalizeProposal(
      { routineId: 'upper', adicionar: [{ exerciseId: 'supino-reto-maquina', seriesPrep: 0, seriesValidas: 4, repsAlvo: 6 }], removerExerciseIds: ['supino-reto-maquina'], motivo: 'm', fontes },
      [treino],
    )!;
    expect(p.adicionar[0].seriesValidas).toBe(4);
    expect(p.removerExerciseIds).toEqual(['supino-reto-maquina']);
  });

  it('limita séries e reps a valores possíveis', () => {
    const p = normalizeProposal(
      { routineId: 'upper', adicionar: [{ exerciseId: 'crucifixo-maquina', seriesPrep: 9, seriesValidas: 0, repsAlvo: 500 }], removerExerciseIds: [], motivo: 'm', fontes },
      [treino],
    )!;
    expect(p.adicionar[0]).toMatchObject({ seriesPrep: 4, seriesValidas: 1, repsAlvo: 50 });
  });

  it('descarta proposta sem fonte válida, com treino ou exercício inexistente', () => {
    const base = { routineId: 'upper', adicionar: [{ exerciseId: 'crucifixo-maquina', seriesPrep: 1, seriesValidas: 3, repsAlvo: 12 }], removerExerciseIds: [], motivo: 'm' };
    expect(normalizeProposal({ ...base, fontes: ['inventado-2099'] }, [treino])).toBeUndefined();
    expect(normalizeProposal({ ...base, fontes, routineId: 'nao-existe' }, [treino])).toBeUndefined();
    expect(normalizeProposal({ ...base, fontes, adicionar: [{ exerciseId: 'nao-existe', seriesPrep: 1, seriesValidas: 3, repsAlvo: 12 }] }, [treino])).toBeUndefined();
  });
});
