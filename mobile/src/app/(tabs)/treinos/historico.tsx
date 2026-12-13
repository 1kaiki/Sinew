import { router } from 'expo-router';
import { View } from 'react-native';

import { BackHeader, Card, Empty, Row, Screen, T } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { useSessions } from '@/lib/db';
import { formatDate, formatVolume } from '@/lib/format';
import { sessionMinutes, sessionVolume } from '@/lib/stats';
import { space } from '@/theme/tokens';

// Todas as sessões salvas, da mais nova para a mais antiga.
export default function Historico() {
  const { user } = useAuth();
  const { items: sessions, loading } = useSessions(user?.uid, 200);

  return (
    <Screen abas>
      <BackHeader title="Histórico de treinos" para="/treinos" />
      {!loading && sessions.length === 0 ? <Empty title="Nada por aqui" text="Os treinos que você salvar aparecem aqui." /> : null}
      {sessions.map((s) => (
        <Card key={s.id} onPress={() => router.push(`/treinos/sessao/${s.id}`)} style={{ paddingVertical: space.md }}>
          <Row style={{ justifyContent: 'space-between' }}>
            <View style={{ flex: 1, gap: 2 }}>
              <T variant="heading">{s.routineNome}</T>
              <T muted variant="small">{`${formatDate(s.inicio)}, ${s.origem === 'relogio' ? 'pelo relógio' : 'pelo celular'}`}</T>
            </View>
            <T muted>{`${sessionMinutes(s)} min, ${formatVolume(sessionVolume(s))}`}</T>
          </Row>
        </Card>
      ))}
    </Screen>
  );
}
