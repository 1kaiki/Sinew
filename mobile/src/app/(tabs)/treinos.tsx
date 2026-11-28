import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { View } from 'react-native';

import { Button, Card, Empty, Header, Row, Screen, T } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { useRoutines, useSessions } from '@/lib/db';
import { formatDate, totalSeries } from '@/lib/format';
import { c, space } from '@/theme/tokens';

export default function Treinos() {
  const { user } = useAuth();
  const { items: routines, loading } = useRoutines(user?.uid);
  const { items: sessions } = useSessions(user?.uid, 30);

  return (
    <Screen>
      <Header title="Treinos" subtitle="Sua divisão" right={<Button variant="secondary" title="Novo" onPress={() => router.push('/treino/novo')} style={{ height: 40 }} />} />

      {!loading && routines.length === 0 ? (
        <Empty title="Sem treinos" text="Crie o primeiro dia da sua divisão." />
      ) : null}

      {routines.map((r) => {
        const ultima = sessions.find((s) => s.routineId === r.id);
        return (
          <Card key={r.id} onPress={() => router.push(`/treino/${r.id}`)}>
            <Row style={{ justifyContent: 'space-between' }}>
              <View style={{ flex: 1, gap: 2 }}>
                <T variant="heading">{r.nome}</T>
                <T variant="small" muted>
                  {r.descricao ? `${r.descricao} · ` : ''}{r.exercicios.length} exercícios · {r.exercicios.reduce((a, e) => a + totalSeries(e), 0)} séries
                </T>
                <T variant="small" faint>{ultima ? `Último: ${formatDate(ultima.inicio)}` : 'Ainda não feito'}</T>
              </View>
              <Ionicons name="play-circle" size={36} color={c.accent} onPress={() => router.push(`/treinar/${r.id}`)} />
            </Row>
          </Card>
        );
      })}

      {sessions.length > 0 ? (
        <View style={{ gap: space.sm }}>
          <T variant="label" muted>Histórico</T>
          {sessions.slice(0, 10).map((s) => (
            <Card key={s.id} onPress={() => router.push(`/sessao/${s.id}`)} style={{ paddingVertical: space.md }}>
              <Row style={{ justifyContent: 'space-between' }}>
                <T>{s.routineNome}</T>
                <T muted variant="small">{formatDate(s.inicio)} · {s.origem === 'relogio' ? 'relógio' : 'celular'}</T>
              </Row>
            </Card>
          ))}
        </View>
      ) : null}
    </Screen>
  );
}
