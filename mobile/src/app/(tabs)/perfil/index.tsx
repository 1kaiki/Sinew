import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Image, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Avatar } from '@/components/Avatar';
import { Grupo, Linha, Row, ScreenStatusBar, Segmented, T } from '@/components/ui';
import { Alert } from '@/lib/alert';
import { useAuth } from '@/lib/auth';
import { saveProfilePhoto, useBodyMetrics, useDevices, useRoutines, useSessions } from '@/lib/db';
import { ageFrom } from '@/lib/diet';
import { diaRelativo, duracaoEsperada, formatDuration, formatVolume, tempoDesde, totalSeries } from '@/lib/format';
import { escolherFotoDePerfil } from '@/lib/foto';
import { fotoDoTreino } from '@/lib/fotos';
import { cargaTotal, estimate1RM, MAX_REPS_FOR_1RM, nextRoutineId, sessionVolume, weekStreak } from '@/lib/stats';
import type { Session } from '@/lib/types';
import { BARRA_ABAS, c, radius, space } from '@/theme/tokens';

// Perfil (estilo A+D): topo grande com a foto e o nome, os números da pessoa
// numa linha com traços finos e os treinos em duas abas: Próximos (a divisão,
// a partir do de hoje) e Feitos (o histórico). Os menus ficam embaixo.

const OBJETIVO = { hipertrofia: 'Hipertrofia', forca: 'Força', emagrecimento: 'Emagrecer', condicionamento: 'Condicionamento' };
const NIVEL = { iniciante: 'iniciante', intermediario: 'intermediário', avancado: 'avançado' };
/** Quantos treinos feitos aparecem aqui; o resto fica no histórico completo. */
const FEITOS_NA_TELA = 15;

/**
 * Treinos em que a pessoa bateu recorde: alguma série válida com 1RM estimado
 * acima de tudo o que ela já tinha feito naquele exercício antes.
 */
function comRecorde(sessions: Session[]) {
  const melhor: Record<string, number> = {};
  const ids = new Set<string>();
  [...sessions]
    .sort((a, b) => a.inicio - b.inicio)
    .forEach((s) => {
      s.sets.forEach((x) => {
        if (x.tipo !== 'valida' || x.reps > MAX_REPS_FOR_1RM) return;
        const e = estimate1RM(cargaTotal(x), x.reps);
        const antes = melhor[x.exerciseId];
        if (antes !== undefined && e > antes) ids.add(s.id);
        if (antes === undefined || e > antes) melhor[x.exerciseId] = e;
      });
    });
  return ids;
}

/** Linha de treino com foto (Próximos e Feitos). */
function LinhaTreino({
  foto,
  nome,
  meta,
  selo,
  seloAzul,
  direita,
  direitaSub,
  destaque,
  onPress,
}: {
  foto?: string;
  nome: string;
  meta: string;
  selo?: string;
  seloAzul?: boolean;
  direita: string;
  direitaSub?: string;
  destaque?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={nome}
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: 104,
        borderRadius: 22,
        backgroundColor: destaque ? 'rgba(47,91,255,0.12)' : 'rgba(255,255,255,0.04)',
        borderWidth: destaque ? 1.5 : 1,
        borderColor: destaque ? c.accent : 'rgba(255,255,255,0.06)',
        padding: 8,
        paddingRight: space.lg,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 14,
        opacity: pressed ? 0.75 : 1,
      })}
    >
      <View style={{ width: 88, height: 88, borderRadius: 16, overflow: 'hidden', backgroundColor: c.surfaceAlt, alignItems: 'center', justifyContent: 'center' }}>
        {foto ? <Image source={{ uri: foto }} resizeMode="cover" style={{ width: 88, height: 88 }} /> : <Ionicons name="barbell-outline" size={34} color={c.textFaint} />}
      </View>
      <View style={{ flex: 1, gap: 4, minWidth: 0 }}>
        <T variant="big" style={{ fontWeight: '800' }} numberOfLines={1}>{nome}</T>
        <T variant="small" muted numberOfLines={2}>{meta}</T>
        {selo ? (
          <View style={{ alignSelf: 'flex-start', borderRadius: radius.pill, paddingHorizontal: 9, paddingVertical: 3, backgroundColor: seloAzul ? c.accent : 'rgba(47,91,255,0.2)' }}>
            <T variant="small" style={{ fontSize: 12, fontWeight: '600', color: seloAzul ? '#fff' : c.accentText }}>{selo}</T>
          </View>
        ) : null}
      </View>
      <View style={{ alignItems: 'flex-end', gap: 2 }}>
        <T style={{ fontSize: 15 }}>{direita}</T>
        {direitaSub ? <T variant="small" faint>{direitaSub}</T> : null}
      </View>
    </Pressable>
  );
}

export default function Perfil() {
  const { user, profile, logout } = useAuth();
  const insets = useSafeAreaInsets();
  const { items: sessions } = useSessions(user?.uid, 120);
  const { items: routines } = useRoutines(user?.uid);
  const { items: medidas } = useBodyMetrics(user?.uid);
  const { items: devices } = useDevices(user?.uid);
  const relogio = devices[0];
  const peso = medidas[0]?.pesoKg ?? profile?.pesoKg;
  const nome = profile?.nome?.trim() || 'Você';
  const [primeiro, ...resto] = nome.split(/\s+/);
  const [trocandoFoto, setTrocandoFoto] = useState(false);
  const [aba, setAba] = useState<'proximos' | 'feitos'>('proximos');
  const recordes = useMemo(() => comRecorde(sessions), [sessions]);

  // Próximos: a divisão a partir do treino de hoje.
  const hojeId = nextRoutineId(routines.map((r) => r.id), sessions);
  const k0 = routines.findIndex((r) => r.id === hojeId);
  const proximos = k0 < 0 ? routines : [...routines.slice(k0), ...routines.slice(0, k0)];

  async function trocarFoto() {
    if (!user || trocandoFoto) return;
    setTrocandoFoto(true);
    try {
      const foto = await escolherFotoDePerfil();
      if (foto) await saveProfilePhoto(user.uid, foto);
    } catch (e) {
      Alert.alert('Não deu pra trocar a foto', String((e as Error).message ?? e));
    } finally {
      setTrocandoFoto(false);
    }
  }

  function removerFoto() {
    if (!user) return;
    Alert.alert('Remover foto?', 'Volta a aparecer a inicial do seu nome.', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Remover', style: 'destructive', onPress: () => saveProfilePhoto(user.uid, null).catch(() => {}) },
    ]);
  }

  const numeros = profile
    ? [
        { rotulo: 'idade', valor: `${ageFrom(profile.nascimento)} anos` },
        { rotulo: 'altura', valor: `${(profile.alturaCm / 100).toFixed(2).replace('.', ',')} m` },
        { rotulo: 'peso', valor: peso ? `${String(peso).replace('.', ',')} kg` : '—' },
        { rotulo: 'sequência', valor: `${weekStreak(sessions)} sem.`, azul: true },
      ]
    : [];

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <ScreenStatusBar dark />
      <LinearGradient colors={['#13235F', '#0B1330', c.bg]} locations={[0, 0.5, 1]} style={{ position: 'absolute', left: 0, right: 0, top: 0, height: insets.top + 300 }} />
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ flexGrow: 1, paddingTop: insets.top + space.md }}>
        <View style={{ paddingHorizontal: space.lg + 4, gap: space.lg }}>
          <Row style={{ alignItems: 'center', gap: 18 }}>
            <View style={{ borderRadius: 52, borderWidth: 3, borderColor: c.accent, padding: 2 }}>
              <Avatar nome={nome} foto={profile?.foto} tamanho={92} cheio editavel onPress={trocarFoto} />
            </View>
            <View style={{ flex: 1, gap: 4, minWidth: 0 }}>
              <T variant="title" style={{ fontSize: 32, lineHeight: 35, letterSpacing: -1 }} numberOfLines={1}>{primeiro}</T>
              {resto.length ? <T variant="title" style={{ fontSize: 32, lineHeight: 35, letterSpacing: -1 }} numberOfLines={1}>{resto.join(' ')}</T> : null}
              {profile ? <T variant="small" muted>{`${OBJETIVO[profile.objetivo]} · ${NIVEL[profile.nivel]}`}</T> : null}
              {trocandoFoto ? (
                <T variant="small" muted>Salvando foto…</T>
              ) : (
                <Pressable accessibilityRole="button" onPress={profile?.foto ? removerFoto : trocarFoto} hitSlop={8} style={{ alignSelf: 'flex-start' }}>
                  <T variant="small" accent style={{ fontWeight: '600' }}>{profile?.foto ? 'Remover foto' : 'Adicionar foto'}</T>
                </Pressable>
              )}
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Ajustes"
              onPress={() => router.push('/ajustes')}
              style={({ pressed }) => ({ alignSelf: 'flex-start', width: 44, height: 44, borderRadius: 22, borderWidth: 1, borderColor: 'rgba(255,255,255,0.14)', backgroundColor: 'rgba(255,255,255,0.06)', alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}
            >
              <Ionicons name="options-outline" size={20} color={c.text} />
            </Pressable>
          </Row>

          {numeros.length ? (
            <Row style={{ gap: 0, alignItems: 'stretch' }}>
              {numeros.map((n, k) => (
                <View key={n.rotulo} style={{ flex: 1, gap: 3, paddingLeft: k ? space.md : 0, borderLeftWidth: k ? 1 : 0, borderLeftColor: 'rgba(255,255,255,0.14)' }}>
                  <T variant="small" faint style={{ fontSize: 12 }}>{n.rotulo}</T>
                  <T variant="heading" style={{ fontSize: 18, color: n.azul ? c.accentText : c.text }} numberOfLines={1}>{n.valor}</T>
                </View>
              ))}
            </Row>
          ) : null}
        </View>

        <View style={{ marginTop: space.xl, borderTopLeftRadius: 30, borderTopRightRadius: 30, backgroundColor: '#10151F', borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.06)', flexGrow: 1, paddingHorizontal: 14, paddingTop: space.md, paddingBottom: BARRA_ABAS + space.lg, gap: space.sm }}>
          <Segmented
            options={[
              { value: 'proximos', label: `Próximos (${routines.length})` },
              { value: 'feitos', label: `Feitos (${sessions.length})` },
            ]}
            value={aba}
            onChange={setAba}
          />

          {aba === 'proximos' ? (
            proximos.length ? (
              proximos.map((r) => {
                const hoje = r.id === hojeId;
                const ultima = sessions.find((s) => s.routineId === r.id);
                const min = duracaoEsperada(r.id, sessions);
                return (
                  <LinhaTreino
                    key={r.id}
                    foto={fotoDoTreino(r.exercicios)}
                    nome={r.nome}
                    meta={`${r.exercicios.length} exercícios · ${r.exercicios.reduce((a, e) => a + totalSeries(e), 0)} séries`}
                    selo={hoje ? 'Hoje' : undefined}
                    seloAzul
                    destaque={hoje}
                    direita={ultima ? diaRelativo(ultima.inicio) : 'novo'}
                    direitaSub={min ? `~${min} min` : undefined}
                    onPress={() => router.push(`/treino/${r.id}`)}
                  />
                );
              })
            ) : (
              <Pressable accessibilityRole="button" onPress={() => router.push('/montar')} style={{ padding: space.lg }}>
                <T muted center>Você ainda não tem treinos. Toque para montar o seu.</T>
              </Pressable>
            )
          ) : sessions.length ? (
            <>
              {sessions.slice(0, FEITOS_NA_TELA).map((s) => {
                const d = new Date(s.inicio);
                return (
                  <LinhaTreino
                    key={s.id}
                    foto={fotoDoTreino(s.sets)}
                    nome={s.routineNome}
                    meta={`${formatDuration((s.fim - s.inicio) / 1000)} · ${s.sets.length} séries · ${formatVolume(sessionVolume(s))}`}
                    selo={recordes.has(s.id) ? '↑ recorde' : undefined}
                    direita={d.toLocaleDateString('pt-BR', { day: 'numeric', month: 'short' }).replace('.', '').replace(' de ', ' ')}
                    direitaSub={d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                    onPress={() => router.push(`/treinos/sessao/${s.id}`)}
                  />
                );
              })}
              {sessions.length > FEITOS_NA_TELA ? (
                <Pressable accessibilityRole="button" onPress={() => router.push('/treinos/historico')} style={{ minHeight: 44, justifyContent: 'center' }}>
                  <T accent center style={{ fontWeight: '600' }}>Ver histórico completo</T>
                </Pressable>
              ) : null}
            </>
          ) : (
            <T muted center style={{ padding: space.lg }}>Nenhum treino feito ainda. Os treinos salvos aparecem aqui.</T>
          )}

          <T variant="small" muted style={{ fontWeight: '600', marginTop: space.lg, marginLeft: 4 }}>Corpo e aparelhos</T>
          <Grupo>
            <Linha
              icon="analytics-outline"
              titulo="Peso e medidas"
              sub={medidas[0] ? `${String(medidas[0].pesoKg).replace('.', ',')} kg, registrado ${diaRelativo(medidas[0].data)}` : 'Registre seu peso'}
              onPress={() => router.push('/perfil/medidas')}
            />
            <Linha
              icon="watch-outline"
              titulo="Relógio"
              sub={relogio ? `Pareado, ${relogio.ultimoSync ? `sincronizado ${tempoDesde(relogio.ultimoSync)}` : 'ainda sem sincronizar'}` : 'Parear seu smartwatch'}
              onPress={() => router.push('/relogio')}
            />
          </Grupo>

          <T variant="small" muted style={{ fontWeight: '600', marginTop: space.sm, marginLeft: 4 }}>Conta</T>
          <Grupo>
            <Linha icon="options-outline" titulo="Ajustes" sub="Seus dados, objetivo e séries padrão" onPress={() => router.push('/ajustes')} />
            <Linha icon="lock-closed-outline" titulo="Conta e privacidade" sub="E-mail, senha, exportar ou apagar dados" onPress={() => router.push('/conta')} />
          </Grupo>

          <Grupo style={{ marginTop: space.sm }}>
            <Linha icon="log-out-outline" cor={c.bad} titulo="Sair da conta" sub={user?.email ?? undefined} onPress={logout} />
          </Grupo>
        </View>
      </ScrollView>
    </View>
  );
}
