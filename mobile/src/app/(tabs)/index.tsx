import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Pressable, View } from 'react-native';

import { Card, Empty, Button, Row, Screen, T } from '@/components/ui';
import { MUSCLE_LABEL } from '@/data/exercises';
import { useAuth } from '@/lib/auth';
import { useRoutines, useSessions } from '@/lib/db';
import { totalSeries } from '@/lib/format';
import { nextRoutineId, sessionMinutes, sessionVolume, summarizeGroups, WEEKLY_SETS_REF } from '@/lib/stats';
import type { Session } from '@/lib/types';
import { c, radius, space } from '@/theme/tokens';

// Tela inicial (docs/telas/01-Main.png). Cada número vem com uma frase que
// explica o que ele é, para ninguém precisar adivinhar.

const DIAS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const LETRAS = ['S', 'T', 'Q', 'Q', 'S', 'S', 'D'];

function dataExtenso(d: Date) {
  const dia = DIAS[d.getDay()];
  return `${dia[0].toUpperCase()}${dia.slice(1)}, ${d.getDate()} de ${MESES[d.getMonth()]}`;
}

/** Os 7 dias da semana atual (segunda a domingo) e se houve treino em cada um. */
function semanaAtual(sessions: Session[], hoje = new Date()) {
  const segunda = new Date(hoje);
  segunda.setHours(0, 0, 0, 0);
  segunda.setDate(segunda.getDate() - ((segunda.getDay() + 6) % 7));
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(segunda);
    d.setDate(segunda.getDate() + i);
    const fim = d.getTime() + 86400000;
    return {
      letra: LETRAS[i],
      dia: d.getDate(),
      treinou: sessions.some((s) => s.inicio >= d.getTime() && s.inicio < fim),
      hoje: d.toDateString() === hoje.toDateString(),
    };
  });
}

function formatKgTotal(kg: number) {
  return `${Math.round(kg).toLocaleString('pt-BR')} kg`;
}

export default function Home() {
  const { user, profile } = useAuth();
  const { items: routines } = useRoutines(user?.uid);
  const { items: sessions } = useSessions(user?.uid);

  const hoje = new Date();
  const proximoId = nextRoutineId(routines.map((r) => r.id), sessions);
  const proximo = routines.find((r) => r.id === proximoId);
  const ultima = sessions[0];
  const semana = semanaAtual(sessions, hoje);
  const feitos = semana.filter((d) => d.treinou).length;
  const meta = profile?.diasPorSemana ?? 5;
  const fraco = summarizeGroups(sessions).find((g) => g.status === 'fraco');

  return (
    <Screen>
      <Row style={{ justifyContent: 'space-between' }}>
        <View>
          <T variant="small" muted>{dataExtenso(hoje)}</T>
          <T variant="title">{`Fala, ${profile?.nome?.split(' ')[0] ?? 'atleta'}`}</T>
        </View>
        <Pressable onPress={() => router.push('/perfil')} style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: c.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
          <T variant="heading" accent>{(profile?.nome ?? 'K')[0]}</T>
        </Pressable>
      </Row>

      {proximo ? (
        <View style={{ backgroundColor: c.accent, borderRadius: radius.xl - 4, padding: space.xl - 4, gap: 4 }}>
          <T variant="small" style={{ color: c.onAccent, opacity: 0.85 }}>Hoje é dia de</T>
          <T variant="display" style={{ color: c.onAccent }}>{proximo.nome}</T>
          <T variant="small" style={{ color: c.onAccent, opacity: 0.9 }}>
            {`${proximo.descricao ? `${proximo.descricao} · ` : ''}${proximo.exercicios.length} exercícios · ${proximo.exercicios.reduce((a, e) => a + totalSeries(e), 0)} séries`}
          </T>
          <Pressable
            onPress={() => router.push(`/treinar/${proximo.id}`)}
            style={({ pressed }) => ({ marginTop: space.md, height: 48, borderRadius: radius.md, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.8 : 1 })}
          >
            <T variant="heading" accent>Começar treino</T>
          </Pressable>
          <T variant="small" center style={{ color: c.onAccent, opacity: 0.8, marginTop: 4, fontSize: 12 }}>ou abra o Forja no relógio</T>
        </View>
      ) : (
        <Empty title="Monte seu primeiro treino" text="Crie os dias da sua divisão na aba Treinos." action={<Button title="Criar treino" onPress={() => router.push('/treinos')} />} />
      )}

      <Card>
        <Row style={{ justifyContent: 'space-between' }}>
          <T variant="heading">Sua semana</T>
          <T variant="small" muted>{`${feitos} de ${meta} treinos feitos`}</T>
        </Row>
        <Row style={{ justifyContent: 'space-between', gap: 0 }}>
          {semana.map((d, i) => (
            <View key={i} style={{ alignItems: 'center', gap: 6 }}>
              <T variant="small" style={{ fontSize: 11, color: d.hoje ? c.accent : c.textMuted, fontWeight: d.hoje ? '700' : '400' }}>{d.letra}</T>
              <View
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: 16,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: d.treinou ? c.accent : d.hoje ? 'transparent' : c.surfaceAlt,
                  borderWidth: d.hoje && !d.treinou ? 2 : 0,
                  borderColor: c.accent,
                }}
              >
                <T variant="small" style={{ fontSize: 12, fontWeight: '600', color: d.treinou ? c.onAccent : d.hoje ? c.accent : c.textMuted }}>{String(d.dia)}</T>
              </View>
            </View>
          ))}
        </Row>
        <T variant="small" muted style={{ fontSize: 12 }}>{`Azul = dias treinados · meta de ${meta} por semana`}</T>
      </Card>

      {ultima ? (
        <Card onPress={() => router.push(`/sessao/${ultima.id}`)}>
          <Row style={{ justifyContent: 'space-between' }}>
            <T variant="heading">{`Último treino: ${ultima.routineNome}`}</T>
            <T variant="small" muted>{DIAS[new Date(ultima.inicio).getDay()]}</T>
          </Row>
          <Row style={{ alignItems: 'flex-start' }}>
            <View style={{ flex: 1 }}><T variant="title" style={{ fontSize: 20 }}>{`${sessionMinutes(ultima)} min`}</T><T variant="small" muted style={{ fontSize: 12 }}>de academia</T></View>
            <View style={{ flex: 1 }}><T variant="title" style={{ fontSize: 20 }}>{String(ultima.sets.length)}</T><T variant="small" muted style={{ fontSize: 12 }}>séries feitas</T></View>
            <View style={{ flex: 1.2 }}><T variant="title" style={{ fontSize: 20 }}>{formatKgTotal(sessionVolume(ultima))}</T><T variant="small" muted style={{ fontSize: 12 }}>levantados</T></View>
          </Row>
        </Card>
      ) : null}

      {fraco ? (
        <Card onPress={() => router.push('/coach')} style={{ backgroundColor: c.accentSoft, borderColor: c.accentSoft }}>
          <Row>
            <Ionicons name="sparkles-outline" size={22} color={c.accent} />
            <View style={{ flex: 1, gap: 2 }}>
              <T variant="heading" style={{ fontSize: 15 }}>{`Seu ${MUSCLE_LABEL[fraco.grupo].toLowerCase()} está ficando pra trás`}</T>
              <T variant="small" muted style={{ fontSize: 12 }}>
                {`${Math.round(fraco.seriesPorSemana)} séries/semana, ideal de ${WEEKLY_SETS_REF.min} a ${WEEKLY_SETS_REF.max}. Ver sugestão`}
              </T>
            </View>
          </Row>
        </Card>
      ) : null}
    </Screen>
  );
}
