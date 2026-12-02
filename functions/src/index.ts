import { initializeApp } from 'firebase-admin/app';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';
import { setGlobalOptions } from 'firebase-functions/v2';
import { onDocumentWritten } from 'firebase-functions/v2/firestore';

import type { Session } from './types';
import { weeklyDeltas } from './weekly';

initializeApp();

// São Paulo: menor latência para o Brasil.
setGlobalOptions({ region: 'southamerica-east1', maxInstances: 5 });

export { coachChat, applyCoachProposal } from './coach';
export { dietSuggest } from './dietAi';
export { createPairCode, pairDevice, unpairDevice, watchRoutines, watchSession } from './watch';
export { deleteAccount, exportMyData } from './account';

/**
 * A cada sessão criada, editada ou apagada (relógio ou celular), ajusta as
 * séries válidas e o volume por grupo muscular da semana. O app lê
 * users/{uid}/stats para gráficos.
 */
export const onSessionWritten = onDocumentWritten('users/{uid}/sessions/{sessionId}', async (event) => {
  const antes = event.data?.before.data() as Session | undefined;
  const depois = event.data?.after.data() as Session | undefined;
  const deltas = weeklyDeltas(antes, depois);
  if (deltas.size === 0) return;

  const db = getFirestore();
  const user = db.collection('users').doc(event.params.uid);
  // Conta apagada (deleteAccount apaga as sessões): não recria dados dela.
  if (!(await user.get()).exists) return;

  const batch = db.batch();
  for (const [semana, d] of deltas) {
    const inc = (o: Record<string, number>) => Object.fromEntries(Object.entries(o).map(([g, v]) => [g, FieldValue.increment(v)]));
    batch.set(
      user.collection('stats').doc(semana),
      {
        semana,
        seriesValidas: inc(d.seriesValidas),
        volumeKg: inc(d.volumeKg),
        sessoes: FieldValue.increment(d.sessoes),
        minutos: FieldValue.increment(d.minutos),
      },
      { merge: true },
    );
  }
  await batch.commit();
});
