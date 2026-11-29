import { describe, expect, it } from 'vitest';

import { dataISO, diaRelativo, duracaoEsperada, formatDuration, formatKg, formatVolume, mascaraData, slug, tempoDesde } from '@/lib/format';
import { plan } from '@/lib/workout';
import { SEED_ROUTINES } from '@/data/seed';

describe('formatos', () => {
  it('duração, carga e volume', () => {
    expect(formatDuration(84)).toBe('1:24');
    expect(formatDuration(3725)).toBe('1:02:05');
    expect(formatDuration(-5)).toBe('0:00');
    expect(formatKg(72.5)).toBe('72,5 kg');
    expect(formatKg(70)).toBe('70 kg');
    expect(formatVolume(7600)).toBe('7,6 t');
    expect(formatVolume(950)).toBe('950 kg');
  });

  it('data de nascimento digitada', () => {
    expect(mascaraData('15032008')).toBe('15/03/2008');
    expect(mascaraData('15/0')).toBe('15/0');
    expect(dataISO('15/03/2008')).toBe('2008-03-15');
    expect(dataISO('31/02/2008')).toBeNull();
    expect(dataISO('01/01/2999')).toBeNull();
    expect(dataISO('1/1/2000')).toBeNull();
  });

  it('textos relativos', () => {
    const hoje = new Date(2026, 10, 28, 18);
    expect(diaRelativo(new Date(2026, 10, 28, 8).getTime(), hoje)).toBe('hoje');
    expect(diaRelativo(new Date(2026, 10, 27, 23).getTime(), hoje)).toBe('ontem');
    expect(diaRelativo(new Date(2026, 10, 26).getTime(), hoje)).toBe('quinta');
    expect(diaRelativo(new Date(2026, 10, 20).getTime(), hoje)).toBe('sexta passada');
    const now = Date.now();
    expect(tempoDesde(now - 5 * 60000, now)).toBe('há 5 min');
    expect(tempoDesde(now - 26 * 3600000, now)).toBe('há 1 dia');
  });

  it('slug sem acento', () => {
    expect(slug('Lower 1')).toBe('lower-1');
    expect(slug('  Pernas & Glúteo ')).toBe('pernas-gluteo');
  });

  it('duração esperada é a mediana e não inventa sem histórico', () => {
    const s = (min: number) => ({ id: String(min), routineId: 'pc', routineNome: 'PC', inicio: 0, fim: min * 60000, origem: 'celular' as const, sets: [] });
    expect(duracaoEsperada('pc', [s(50), s(60), s(55)])).toBe(55);
    expect(duracaoEsperada('bto', [s(50)])).toBeNull();
  });
});

describe('plano de séries', () => {
  it('aquecimento antes das válidas, com o descanso de cada tipo', () => {
    const pc = SEED_ROUTINES.find((r) => r.id === 'pc')!;
    const p = plan(pc.exercicios);
    expect(p.length).toBe(pc.exercicios.reduce((a, e) => a + e.seriesPrep + e.seriesValidas, 0));
    const primeiro = p.filter((x) => x.exIndex === 0);
    expect(primeiro.map((x) => x.tipo)).toEqual(['prep', 'prep', 'prep', 'valida', 'valida']);
    expect(primeiro[0].descansoSeg).toBe(60);
    expect(primeiro[4].descansoSeg).toBe(120);
  });
});
