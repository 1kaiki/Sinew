import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { BodyPair } from '@/components/BodyMap';
import { Button, Card, Grupo, Header, IconeBotao, Linha, Pill, Row, Screen, Stage, T } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { routineParts } from '@/lib/body';
import { saveRoutines, useRoutines, useSessions } from '@/lib/db';
import { diaRelativo, duracaoEsperada, totalSeries } from '@/lib/format';
import { nextRoutineId } from '@/lib/stats';
import { body, c, radius, space } from '@/theme/tokens';

// Lista de treinos (docs/telas/09-Treinos.png). O próximo da sequência fica
// no palco escuro; cada cartão mostra no corpo o que o treino trabalha.

function Play({ id, light }: { id: string; light?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Começar treino"
      onPress={() => router.push(`/treinar/${id}`)}
      hitSlop={8}
      style={({ pressed }) => ({
        width: light ? 60 : 54,
        height: light ? 60 : 54,
        borderRadius: 32,
        backgroundColor: light ? '#FFFFFF' : c.accentSoft,
        alignItems: 'center',
        justifyContent: 'center',
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <Ionicons name="play" size={22} color={c.accent} style={{ marginLeft: 3 }} />
    </Pressable>
  );
}

/** Chip escuro com um número do treino de hoje (exercícios, séries, tempo). */
function ChipPalco({ texto }: { texto: string }) {
  return (
    <View style={{ backgroundColor: c.stage2, borderRadius: radius.pill, paddingHorizontal: space.md, paddingVertical: 6 }}>
      <T variant="small" tone="stage" style={{ fontWeight: '600' }}>{texto}</T>
    </View>
  );
}

export default function Treinos() {
  const { user, profile } = useAuth();
  const { items: routines, loading } = useRoutines(user?.uid);
  const { items: sessions } = useSessions(user?.uid, 60);
  const hojeId = nextRoutineId(routines.map((r) => r.id), sessions);
  const [organizando, setOrganizando] = useState(false);
  // Os outros treinos na ordem em que vêm depois do de hoje.
  const k0 = routines.findIndex((r) => r.id === hojeId);
  const seguintes = k0 < 0 ? routines : [...routines.slice(k0 + 1), ...routines.slice(0, k0)];

  // Troca a posição de dois treinos na divisão (campo ordem).
  function mover(i: number, d: number) {
    const j = i + d;
    if (!user || j < 0 || j >= routines.length) return;
    const lista = [...routines];
    [lista[i], lista[j]] = [lista[j], lista[i]];
    saveRoutines(user.uid, lista.map((r, k) => ({ ...r, ordem: k }))).catch(() => {});
  }

  return (
    <Screen>
      <Header
        subtitle={`Divisão de ${routines.length} ${routines.length === 1 ? 'dia' : 'dias'}`}
        title="Treinos"
        right={
          <Row style={{ gap: space.sm }}>
            {routines.length > 1 ? (
              <Button variant={organizando ? 'primary' : 'secondary'} small title={organizando ? 'Pronto' : 'Ordem'} onPress={() => setOrganizando(!organizando)} />
            ) : null}
            <Button variant="secondary" small title="+ Novo" onPress={() => router.push('/treino/novo')} />
          </Row>
        }
      />

      

      {organizando
        ? routines.map((r, i) => (
            <Card key={r.id} style={{ paddingVertical: space.md }}>
              <Row>
                <T variant="heading" style={{ flex: 1, fontSize: 20 }}>{r.nome}</T>
                <IconeBotao icon="arrow-up" label="Subir" tamanho={24} cor={c.text} desativado={i === 0} onPress={() => mover(i, -1)} />
                <IconeBotao icon="arrow-down" label="Descer" tamanho={24} cor={c.text} desativado={i === routines.length - 1} onPress={() => mover(i, 1)} />
              </Row>
            </Card>
          ))
        : null}

      {!organizando && routines.length === 0 && !loading ? (
        <Card onPress={() => router.push('/montar')} highlight>
          <T variant="heading">Montar meu treino</T>
          <T muted>Escolha uma divisão pronta e as suas séries, ou comece do zero.</T>
        </Card>
      ) : null}

      {!organizando
        ? routines
            .filter((r) => r.id === hojeId)
            .map((r) => {
              const min = duracaoEsperada(r.id, sessions);
              const ultima = sessions.find((s) => s.routineId === r.id);
              return (
                <Stage key={r.id} style={{ gap: space.md }}>
                  <Row style={{ justifyContent: 'space-between' }}>
                    <Pill text="Hoje" />
                    <T variant="small" tone="stageMuted">{ultima ? `Feito ${diaRelativo(ultima.inicio)}` : 'Ainda não feito'}</T>
                  </Row>
                  <Row style={{ alignItems: 'flex-end', gap: space.sm }}>
                    <View style={{ flex: 1, gap: 2 }}>
                      <T variant="hero" tone="stage" style={{ fontSize: 36, lineHeight: 40 }} numberOfLines={2}>{r.nome}</T>
                      {r.descricao ? <T tone="stageMuted" numberOfLines={2}>{r.descricao}</T> : null}
                      <Row style={{ gap: 6, marginTop: space.sm, flexWrap: 'wrap' }}>
                        <ChipPalco texto={`${r.exercicios.length} exercícios`} />
                        <ChipPalco texto={`${r.exercicios.reduce((a, e) => a + totalSeries(e), 0)} séries`} />
                        {min ? <ChipPalco texto={`~${min} min`} /> : null}
                      </Row>
                    </View>
                    <BodyPair
                      sexo={profile?.sexo}
                      scale={0.24}
                      gap={0}
                      palette="stage"
                      front={routineParts(r.exercicios, 'front', body.stage)}
                      back={routineParts(r.exercicios, 'back', body.stage)}
                    />
                  </Row>
                  <Button title={`Começar ${r.nome}`} onPress={() => router.push(`/treinar/${r.id}`)} />
                  <Pressable accessibilityRole="button" onPress={() => router.push(`/treino/${r.id}`)} style={{ alignItems: 'center', minHeight: 40, justifyContent: 'center' }}>
                    <T tone="stageMuted" style={{ fontWeight: '600' }}>Editar treino</T>
                  </Pressable>
                </Stage>
              );
            })
        : null}

      {!organizando && seguintes.length ? (
        <>
          <T variant="small" muted style={{ fontWeight: '600', marginBottom: -space.sm }}>Próximos na divisão</T>
          <Grupo>
            {seguintes.map((r, k) => {
              const min = duracaoEsperada(r.id, sessions);
              const series = r.exercicios.reduce((a, e) => a + totalSeries(e), 0);
              return (
                <Pressable
                  key={r.id}
                  accessibilityRole="button"
                  accessibilityLabel={`Editar ${r.nome}`}
                  onPress={() => router.push(`/treino/${r.id}`)}
                  style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.md, paddingLeft: space.lg, paddingRight: space.md, backgroundColor: pressed ? c.surfaceAlt : 'transparent' })}
                >
                  <View style={{ width: 34, height: 34, borderRadius: radius.md, backgroundColor: c.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
                    <T variant="heading" style={{ color: c.accent, fontSize: 15 }}>{String(k + 2)}</T>
                  </View>
                  <View style={{ flex: 1, gap: 2 }}>
                    <T variant="heading" style={{ fontSize: 17 }} numberOfLines={1}>{r.nome}</T>
                    <T variant="small" muted numberOfLines={2}>{[r.descricao, `${series} séries`, min ? `~${min} min` : ''].filter(Boolean).join('. ')}</T>
                  </View>
                  <Play id={r.id} />
                </Pressable>
              );
            })}
          </Grupo>
        </>
      ) : null}

      {!organizando && routines.length > 0 ? (
        <Grupo>
          {sessions.length > 0 ? <Linha icon="time-outline" titulo="Histórico de treinos" onPress={() => router.push('/treinos/historico')} /> : null}
          <Linha icon="git-branch-outline" titulo="Montar outra divisão" onPress={() => router.push('/montar')} />
        </Grupo>
      ) : null}
    </Screen>
  );
}
