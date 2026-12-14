import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CartaoFoto, FotoFundo } from '@/components/Foto';
import { Avatar } from '@/components/Avatar';
import { MelhoreTreino } from '@/components/MelhoreTreino';
import { Button, Card, Metric, Row, ScreenStatusBar, Stage, T } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { summarizeRegions } from '@/lib/body';
import { fotoDoTreino } from '@/lib/fotos';
import { useAgua, useDietPlan, useFoodLog, useRoutines, useSessions } from '@/lib/db';
import { itensComidos, waterGoal } from '@/lib/diet';
import { diaId, sumMacros } from '@/lib/foods';
import { marcadas } from '@/lib/refeicoes';
import { loadPending, type PendingWorkout } from '@/lib/pending';
import { dataExtenso, diaRelativo, duracaoEsperada, totalSeries } from '@/lib/format';
import { nextRoutineId, sessionMinutes, sessionVolume, WEEKLY_SETS_REF } from '@/lib/stats';
import type { Routine, Session } from '@/lib/types';
import { BARRA_ABAS, c, radius, space, theme } from '@/theme/tokens';

// Tela inicial (estilo A+D: foto do treino de hoje no topo, outros treinos em
// cartões com foto). Cada número vem com uma legenda que explica o que ele é.

const LETRAS = ['S', 'T', 'Q', 'Q', 'S', 'S', 'D'];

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

/**
 * Topo do Início: a foto do primeiro exercício do treino de hoje ocupa a
 * largura toda, com o nome do treino e os exercícios por cima (estilo A+D).
 */
function TreinoDeHoje({ routine, sessions, emAndamento, topo, nome, foto, onPerfil }: {
  routine: Routine;
  sessions: Session[];
  emAndamento?: number;
  topo: number;
  nome: string;
  foto?: string;
  onPerfil: () => void;
}) {
  const min = duracaoEsperada(routine.id, sessions);
  const series = routine.exercicios.reduce((a, e) => a + totalSeries(e), 0);
  const meta = [`${routine.exercicios.length} exercícios`, `${series} séries`, min ? `cerca de ${min} min` : ''].filter(Boolean).join(' · ');
  return (
    <View>
      <FotoFundo uri={fotoDoTreino(routine.exercicios)} altura={topo + 410}>
        <Row style={{ position: 'absolute', left: space.lg + 4, right: space.lg + 4, top: topo + space.md }}>
          <Avatar nome={nome} foto={foto} onPress={onPerfil} />
          <View style={{ flex: 1, gap: 1 }}>
            <T variant="small" style={{ color: '#C9D0E0' }}>{dataExtenso(new Date())}</T>
            <T variant="heading">{`Bom treino, ${nome}`}</T>
          </View>
        </Row>
        <View style={{ position: 'absolute', left: space.lg + 4, right: space.lg + 4, bottom: space.lg, gap: 6 }}>
          <View style={{ alignSelf: 'flex-start', backgroundColor: c.accent, borderRadius: radius.pill, paddingHorizontal: 12, paddingVertical: 5 }}>
            <T variant="small" style={{ color: '#fff', fontWeight: '600' }}>{emAndamento ? 'Treino em andamento' : 'Treino de hoje'}</T>
          </View>
          <T variant="hero" numberOfLines={1} style={{ fontSize: routine.nome.length <= 6 ? 52 : 38, lineHeight: routine.nome.length <= 6 ? 58 : 44, letterSpacing: -1.6 }}>{routine.nome}</T>
          <T style={{ color: '#C9D0E0' }}>{emAndamento ? `${emAndamento} ${emAndamento === 1 ? 'série feita' : 'séries feitas'} até agora` : meta}</T>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 6, marginRight: -(space.lg + 4) }} contentContainerStyle={{ gap: space.sm, paddingRight: space.lg }}>
            {routine.exercicios.map((e, k) => (
              <View key={k} style={{ height: 34, justifyContent: 'center', paddingHorizontal: 14, borderRadius: radius.pill, backgroundColor: 'rgba(255,255,255,0.10)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.14)' }}>
                <T variant="small">{e.nome}</T>
              </View>
            ))}
          </ScrollView>
        </View>
      </FotoFundo>
      <View style={{ paddingHorizontal: space.lg + 4, paddingTop: space.md }}>
        <Button
          title={emAndamento ? 'Continuar treino' : 'Começar treino'}
          onPress={() => router.push(`/treinar/${routine.id}`)}
          style={{ shadowColor: c.accent, shadowOpacity: 0.35, shadowRadius: 18, shadowOffset: { width: 0, height: 10 } }}
        />
        {!emAndamento ? <T muted center variant="small" style={{ marginTop: space.sm }}>ou abra o Sinew no relógio</T> : null}
      </View>
    </View>
  );
}

/** Os outros treinos em cartões com foto, que deslizam para o lado. */
function OutrosTreinos({ routines, sessions, atual }: { routines: Routine[]; sessions: Session[]; atual?: string }) {
  const outros = routines.filter((r) => r.id !== atual);
  if (!outros.length) return null;
  return (
    <View style={{ gap: space.md }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <T variant="heading" style={{ fontSize: 18 }}>Seus outros treinos</T>
        <Pressable accessibilityRole="link" onPress={() => router.push('/treinos')} hitSlop={10}>
          <T accent style={{ fontWeight: '600' }}>Ver todos</T>
        </Pressable>
      </Row>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -(space.lg + 4) }} contentContainerStyle={{ gap: space.md, paddingHorizontal: space.lg + 4 }}>
        {outros.map((r) => {
          const ultima = sessions.find((s) => s.routineId === r.id);
          return (
            <CartaoFoto
              key={r.id}
              uri={fotoDoTreino(r.exercicios)}
              titulo={r.nome}
              linhas={[`${r.exercicios.length} exercícios${ultima ? ` · último ${diaRelativo(ultima.inicio, new Date())}` : ''}`]}
              largura={236}
              altura={156}
              onPress={() => router.push(`/treino/${r.id}`)}
              onPlay={() => router.push(`/treinar/${r.id}`)}
            />
          );
        })}
      </ScrollView>
    </View>
  );
}

/** Calorias que faltam e água de hoje, se a pessoa tem dieta. Toque leva à Dieta. */
function HojeNaDieta({ uid }: { uid?: string }) {
  const plan = useDietPlan(uid);
  const hoje = diaId();
  const dia = useFoodLog(uid, hoje);
  const agua = useAgua(uid, hoje);
  const { items: sessoes } = useSessions(uid, 5);
  if (!plan) return null;
  const comeu = sumMacros(itensComidos({ itens: dia.itens, concluidas: marcadas(dia) })).kcal;
  const falta = Math.round(plan.caloriasMeta - comeu);
  const pct = Math.max(0, Math.min(1, comeu / plan.caloriasMeta));
  const treinou = sessoes.some((x) => diaId(new Date(x.inicio)) === hoje);
  const metaAgua = waterGoal(plan, treinou).ml;
  const bebeu = agua.reduce((a, n) => a + n, 0);
  const litros = (ml: number) => `${(ml / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} L`;
  const caixa = { flex: 1, backgroundColor: c.surface, borderRadius: radius.card, borderWidth: 1, borderColor: c.border, padding: space.lg, gap: space.sm } as const;
  return (
    <Row style={{ gap: space.md, alignItems: 'stretch' }}>
      <Pressable accessibilityRole="button" onPress={() => router.push('/dieta')} style={({ pressed }) => [caixa, { opacity: pressed ? 0.7 : 1 }]}>
        <T variant="big" style={{ fontSize: 24 }}>{Math.abs(falta).toLocaleString('pt-BR')}</T>
        <T muted variant="small">{falta >= 0 ? 'kcal faltam hoje' : 'kcal acima da meta'}</T>
        <View style={{ height: 6, borderRadius: 3, backgroundColor: c.surfaceAlt }}>
          <View style={{ width: `${pct * 100}%`, height: 6, borderRadius: 3, backgroundColor: c.accent }} />
        </View>
      </Pressable>
      <Pressable accessibilityRole="button" onPress={() => router.push('/dieta')} style={({ pressed }) => [caixa, { opacity: pressed ? 0.7 : 1 }]}>
        <Row style={{ alignItems: 'baseline', gap: 4 }}>
          <T variant="big" style={{ fontSize: 24 }}>{litros(bebeu)}</T>
          <T muted variant="small">{`de ${litros(metaAgua)}`}</T>
        </Row>
        <T muted variant="small">água hoje</T>
        <View style={{ height: 6, borderRadius: 3, backgroundColor: c.surfaceAlt }}>
          <View style={{ width: `${Math.min(1, bebeu / metaAgua) * 100}%`, height: 6, borderRadius: 3, backgroundColor: '#2BA3E0' }} />
        </View>
      </Pressable>
    </Row>
  );
}

/**
 * Séries válidas por semana dos músculos treinados (média das últimas 4
 * semanas), do mais atrasado para o mais treinado, com a faixa de 10 a 20
 * marcada. Barras finas: a tela Corpo tem o mapa completo.
 */
function SeriesNaSemana({ sessions }: { sessions: Session[] }) {
  const lista = useMemo(
    () =>
      summarizeRegions(sessions)
        .filter((r) => r.status !== 'sem-dados')
        .sort((a, b) => a.seriesPorSemana - b.seriesPorSemana)
        .slice(0, 5),
    [sessions],
  );
  if (!lista.length) return null;
  const teto = WEEKLY_SETS_REF.max * 1.25;
  const pos = (n: number) => `${(Math.min(n, teto) / teto) * 100}%` as const;
  return (
    <Card onPress={() => router.push('/corpo')} style={{ gap: space.md }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <T variant="heading" style={{ fontSize: 18 }}>Séries por semana</T>
        <T muted variant="small">{`ideal ${WEEKLY_SETS_REF.min} a ${WEEKLY_SETS_REF.max}`}</T>
      </Row>
      {lista.map((r) => {
        const abaixo = r.status === 'fraco';
        const n = Math.round(r.seriesPorSemana * 10) / 10;
        return (
          <Row key={r.region.id} style={{ gap: space.md }}>
            <T style={{ width: 128, fontSize: 15, color: abaixo ? c.warn : c.text, fontWeight: abaixo ? '600' : '400' }} numberOfLines={1}>{r.region.nome}</T>
            <View style={{ flex: 1, height: 8, borderRadius: 4, backgroundColor: c.surfaceAlt, overflow: 'hidden' }}>
              <View style={{ position: 'absolute', left: pos(WEEKLY_SETS_REF.min), width: `${((WEEKLY_SETS_REF.max - WEEKLY_SETS_REF.min) / teto) * 100}%`, top: 0, bottom: 0, backgroundColor: theme.dark ? '#2A3245' : '#DCE1EA' }} />
              <View style={{ width: pos(r.seriesPorSemana), height: 8, borderRadius: 4, backgroundColor: abaixo ? c.warn : c.accent }} />
            </View>
            <T variant="heading" style={{ width: 34, textAlign: 'right', fontSize: 15, color: abaixo ? c.warn : c.text }}>{n.toLocaleString('pt-BR')}</T>
          </Row>
        );
      })}
      <T muted variant="small">Média das últimas 4 semanas. A faixa mais escura é o ideal. Toque para ver o corpo todo.</T>
    </Card>
  );
}

export default function Home() {
  const { user, profile } = useAuth();
  const { items: routines, loading: carregando } = useRoutines(user?.uid);
  const { items: sessions } = useSessions(user?.uid, 120);

  const [pendente, setPendente] = useState<PendingWorkout | null>(null);
  // Um treino que ficou pela metade neste aparelho aparece no lugar do próximo.
  useFocusEffect(
    useCallback(() => {
      loadPending().then(setPendente);
    }, []),
  );

  const hoje = new Date();
  const proximoId = nextRoutineId(routines.map((r) => r.id), sessions);
  const emCurso = pendente ? routines.find((r) => r.id === pendente.routineId) : undefined;
  const proximo = emCurso ?? routines.find((r) => r.id === proximoId);
  const feitasAgora = emCurso && pendente ? Object.keys(pendente.feitas).length : 0;
  const ultima = sessions[0];
  const semana = semanaAtual(sessions, hoje);
  const feitos = semana.filter((d) => d.treinou).length;
  const meta = profile?.diasPorSemana ?? 5;
  // O músculo mais atrasado entre os que a pessoa já treina.
  const atrasado = useMemo(
    () =>
      summarizeRegions(sessions)
        .filter((r) => r.status === 'fraco')
        .sort((a, b) => a.seriesPorSemana - b.seriesPorSemana)[0],
    [sessions],
  );
  const nome = profile?.nome?.split(' ')[0] ?? 'atleta';
  const insets = useSafeAreaInsets();

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <ScreenStatusBar dark />
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: BARRA_ABAS + space.lg }}>
      {proximo ? (
        <TreinoDeHoje routine={proximo} sessions={sessions} emAndamento={feitasAgora} topo={insets.top} nome={nome} foto={profile?.foto} onPerfil={() => router.push('/perfil')} />
      ) : carregando ? (
        // Enquanto os treinos chegam: o mesmo espaço do topo, sem dizer que
        // não há treino (senão o "Monte seu treino" pisca na tela).
        <FotoFundo altura={insets.top + 410} />
      ) : (
        <View style={{ paddingTop: insets.top + space.lg, paddingHorizontal: space.lg + 4, gap: space.lg }}>
          <Row style={{ justifyContent: 'space-between' }}>
            <View style={{ gap: 2 }}>
              <T muted style={{ fontSize: 16 }}>{dataExtenso(hoje)}</T>
              <T variant="title" style={{ fontSize: 32 }}>{`Fala, ${nome}`}</T>
            </View>
            <Avatar nome={nome} foto={profile?.foto} onPress={() => router.push('/perfil')} />
          </Row>
          <Stage style={{ padding: space.xl, gap: space.md }}>
            <T variant="label" tone="stageMuted" style={{ fontSize: 13 }}>Primeiro passo</T>
            <T variant="title" tone="stage">Monte seu treino</T>
            <T tone="stageMuted" style={{ fontSize: 16 }}>Escolha a divisão e as suas séries. O app mostra no corpo quanto cada músculo vai treinar por semana.</T>
            <Button title="Montar meu treino" onPress={() => router.push('/montar')} />
          </Stage>
        </View>
      )}

      <View style={{ paddingHorizontal: space.lg + 4, paddingTop: space.xl, gap: space.lg }}>
      <OutrosTreinos routines={routines} sessions={sessions} atual={proximo?.id} />

      <Card style={{ gap: space.md }}>
        <Row style={{ justifyContent: 'space-between' }}>
          <T variant="heading" style={{ fontSize: 18 }}>Sua semana</T>
          <T muted>
            <T variant="heading" style={{ fontSize: 15 }}>{`${feitos} de ${meta}`}</T>
            {' treinos feitos'}
          </T>
        </Row>
        <Row style={{ justifyContent: 'space-between', gap: 0 }}>
          {semana.map((d, i) => (
            <View key={i} style={{ alignItems: 'center', gap: 6 }}>
              <T variant="small" style={{ color: d.hoje ? c.accent : c.textMuted, fontWeight: d.hoje ? '700' : '500' }}>{d.letra}</T>
              <View
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: 18,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: d.treinou ? c.accent : d.hoje ? 'transparent' : c.surfaceAlt,
                  borderWidth: d.hoje && !d.treinou ? 2 : 0,
                  borderColor: c.accent,
                }}
              >
                <T variant="small" style={{ fontSize: 14, fontWeight: '700', color: d.treinou ? c.onAccent : d.hoje ? c.accent : c.textMuted }}>{String(d.dia)}</T>
              </View>
            </View>
          ))}
        </Row>
      </Card>

      <HojeNaDieta uid={user?.uid} />

      <SeriesNaSemana sessions={sessions} />

      <MelhoreTreino uid={user?.uid} profile={profile} routines={routines} />

      {ultima ? (
        <Card onPress={() => router.push(`/treinos/sessao/${ultima.id}`)} style={{ gap: space.md }}>
          <Row style={{ justifyContent: 'space-between' }}>
            <T variant="heading" style={{ fontSize: 18, flex: 1 }} numberOfLines={1}>{`Último treino: ${ultima.routineNome}`}</T>
            <T muted>{diaRelativo(ultima.inicio, hoje)}</T>
          </Row>
          <Row style={{ alignItems: 'flex-start' }}>
            <Metric value={`${sessionMinutes(ultima)} min`} label="de academia" style={{ flex: 1 }} />
            <Metric value={String(ultima.sets.length)} label="séries feitas" style={{ flex: 1 }} />
            <Metric value={formatKgTotal(sessionVolume(ultima))} label="levantados" style={{ flex: 1.2 }} />
          </Row>
        </Card>
      ) : null}

      {atrasado ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push(`/corpo/${atrasado.region.id}`)}
          style={({ pressed }) => ({ backgroundColor: theme.dark ? 'rgba(255,181,71,0.12)' : '#FFF4DF', borderWidth: theme.dark ? 1 : 0, borderColor: 'rgba(255,181,71,0.35)', borderRadius: radius.card, padding: space.lg, opacity: pressed ? 0.8 : 1 })}
        >
          <Row style={{ alignItems: 'flex-start' }}>
            <View style={{ width: 44, height: 44, borderRadius: radius.md, backgroundColor: theme.dark ? 'rgba(255,181,71,0.2)' : '#FBE3B5', alignItems: 'center', justifyContent: 'center' }}>
              <MaterialCommunityIcons name="whistle-outline" size={24} color={theme.dark ? c.warn : '#8A5A00'} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <T variant="heading">{`${atrasado.region.nome} ficando pra trás`}</T>
              <T muted>
                {`${Math.round(atrasado.seriesPorSemana)} séries por semana. O ideal é de ${WEEKLY_SETS_REF.min} a ${WEEKLY_SETS_REF.max}.`}
              </T>
            </View>
          </Row>
        </Pressable>
      ) : null}
      </View>
      </ScrollView>
    </View>
  );
}
