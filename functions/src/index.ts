import { initializeApp } from 'firebase-admin/app';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';
import { setGlobalOptions } from 'firebase-functions/v2';
import { onDocumentCreated } from 'firebase-functions/v2/firestore';

import { isoWeek } from './stats';
import type { Session } from './types';

initializeApp();

// São Paulo: menor latência para o Brasil.
setGlobalOptions({ region: 'southamerica-east1', maxInstances: 5 });

export { coachChat, applyCoachProposal } from './coach';
export { dietSuggest } from './dietAi';
export { createPairCode, pairDevice, watchRoutines, watchSession } from './watch';
export { deleteAccount, exportMyData } from './account';

/**
 * A cada sessão salva (relógio ou celular), soma as séries válidas e o volume
 * por grupo muscular na semana. O app lê users/{uid}/stats para gráficos.
 */
export const onSessionCreated = onDocumentCreated('users/{uid}/sessions/{sessionId}', async (event) => {
  const s = event.data?.data() as Session | undefined;
  if (!s) return;
  const semana = isoWeek(s.inicio);
  const seriesValidas: Record<string, FieldValue> = {};
  const volumeKg: Record<string, FieldValue> = {};
  const contagem = new Map<string, { series: number; volume: number }>();
  for (const set of s.sets) {
    const atual = contagem.get(set.grupo) ?? { series: 0, volume: 0 };
    if (set.tipo === 'valida') atual.series += 1;
    atual.volume += set.cargaKg * set.reps;
    contagem.set(set.grupo, atual);
  }
  for (const [grupo, v] of contagem) {
    seriesValidas[grupo] = FieldValue.increment(v.series);
    volumeKg[grupo] = FieldValue.increment(v.volume);
  }
  await getFirestore()
    .collection('users')
    .doc(event.params.uid)
    .collection('stats')
    .doc(semana)
    .set(
      {
        semana,
        seriesValidas,
        volumeKg,
        sessoes: FieldValue.increment(1),
        minutos: FieldValue.increment(Math.round((s.fim - s.inicio) / 60000)),
      },
      { merge: true },
    );
});
