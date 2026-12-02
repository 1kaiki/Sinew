import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Alert } from '@/lib/alert';

import { porExercicio, SetRow } from '@/components/SessionParts';

import { BodyPair } from '@/components/BodyMap';
import { BackHeader, Card, Metric, Row, Screen, Stage, T } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { routineParts } from '@/lib/body';
import { deleteSession, useSessions } from '@/lib/db';
import { dataCurta, formatVolume } from '@/lib/format';
import { sessionMinutes, sessionVolume } from '@/lib/stats';
import { body, c, space } from '@/theme/tokens';

// Detalhe de uma sessão salva (docs/telas/05-Sessao.png).

export default function SessionDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user, profile } = useAuth();
  const { items, loading } = useSessions(user?.uid, 200);
  const [todos, setTodos] = useState(false);
  const s = items.find((x) => x.id === id);

  if (!s) return <Screen><BackHeader /><T muted>{loading ? 'Carregando…' : 'Treino não encontrado.'}</T></Screen>;

  const grupos = porExercicio(s.sets);
  const visiveis = todos ? grupos : grupos.slice(0, 2);

  return (
    <Screen>
      <BackHeader
        right={
          <Ionicons
            name="trash-outline"
            size={24}
            color={c.bad}
            accessibilityLabel="Apagar treino do histórico"
            onPress={() =>
              Alert.alert('Apagar este treino?', 'Some do histórico e das contas do corpo. Não dá pra desfazer.', [
                { text: 'Cancelar', style: 'cancel' },
                {
                  text: 'Apagar',
                  style: 'destructive',
                  onPress: () => {
                    if (user) deleteSession(user.uid, s.id).catch(() => {});
                    router.back();
                  },
                },
              ])
            }
          />
        }
      />
      <Stage style={{ paddingVertical: space.lg }}>
        <Row>
          <BodyPair sexo={profile?.sexo} scale={0.27} gap={0} front={routineParts(s.sets, 'front', body.stage)} back={routineParts(s.sets, 'back', body.stage)} />
          <View style={{ flex: 1, gap: 2 }}>
            <T tone="stageMuted">{`${dataCurta(s.inicio)} · ${s.origem === 'relogio' ? 'pelo relógio' : 'pelo celular'}`}</T>
            <T variant="display" tone="stage" style={{ fontSize: 34 }} numberOfLines={1}>{s.routineNome}</T>
            <Row style={{ gap: space.lg, flexWrap: 'wrap' }}>
              <Metric stage size="heading" value={`${sessionMinutes(s)} min`} label="total" />
              <Metric stage size="heading" value={String(s.sets.length)} label="séries" />
              <Metric stage size="heading" value={formatVolume(sessionVolume(s))} label="levantado" />
              {s.fcMedia ? <Metric stage size="heading" value={String(s.fcMedia)} label="bpm médio" /> : null}
            </Row>
          </View>
        </Row>
      </Stage>

      {visiveis.map((g, gi) => (
        <Card key={`${g.nome}-${gi}`} style={{ gap: space.sm }}>
          <T variant="heading" style={{ fontSize: 19, marginBottom: 2 }}>{g.nome}</T>
          {g.sets.map((x, i) => (
            <SetRow key={i} x={x} />
          ))}
        </Card>
      ))}

      {grupos.length > 2 ? (
        <Pressable accessibilityRole="button" onPress={() => setTodos(!todos)} style={{ alignItems: 'center' }}>
          <T muted style={{ fontSize: 17 }}>{todos ? 'Mostrar menos' : `+ ${grupos.length - 2} exercícios`}</T>
        </Pressable>
      ) : null}
    </Screen>
  );
}
