import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, TextInput, View, type ScrollViewInstance } from 'react-native';
import { Alert } from '@/lib/alert';
import { SafeAreaView } from 'react-native-safe-area-context';

import { SemEvidencia } from '@/components/Fontes';
import { Button, Card, Row, ScreenStatusBar, SemInternet, T } from '@/components/ui';
import { findExercise } from '@/data/exercises';
import { useAuth } from '@/lib/auth';
import { applyProposal, askCoach } from '@/lib/api';
import { garantirAutorizacaoIA } from '@/lib/consentimentoIA';
import { regionOfGroup, REGIONS, summarizeRegions, type Region, type RegionSummary } from '@/lib/body';
import { clearCoach, useCoachMessages, useSessions } from '@/lib/db';
import { slug } from '@/lib/format';
import { useOnline } from '@/lib/rede';
import { WEEKLY_SETS_REF } from '@/lib/stats';
import type { CoachMessage } from '@/lib/types';
import { BARRA_ABAS, c, radius, space, type, theme } from '@/theme/tokens';

// Coach (docs/telas/13-Coach.png). A IA responde só com base na base de
// evidências e nos treinos do usuário (functions/src/coach.ts). Mudança de
// treino só acontece se o usuário tocar em "Aplicar no treino".

const SUGESTOES = [
  'Quero desenvolver mais meu ombro',
  'Quais são meus pontos fracos?',
  'Minha carga travou no supino, o que faço?',
  'Minha dieta está ajudando meu treino?',
  'Estou comendo proteína suficiente?',
];

const fmt = (n: number) => n.toFixed(n % 1 ? 1 : 0).replace('.', ',');

/** Regiões citadas na pergunta ou mexidas pela proposta. */
function regioesDaConversa(pergunta: string, m: CoachMessage): Region[] {
  const ids = new Set<string>();
  for (const e of m.proposta?.adicionar ?? []) {
    const r = regionOfGroup(e.grupo);
    if (r) ids.add(r.id);
  }
  const q = slug(pergunta);
  for (const r of REGIONS) if (q.includes(slug(r.nome)) || q.includes(r.id)) ids.add(r.id);
  // "ombro" na pergunta também traz o posterior: são cabeças do mesmo músculo.
  if (ids.has('ombro')) ids.add('ombro-posterior');
  return REGIONS.filter((r) => ids.has(r.id)).slice(0, 3);
}

/** "Como está hoje": os números do usuário, calculados no app (não pela IA). */
function ComoEsta({ regioes, resumo }: { regioes: Region[]; resumo: RegionSummary[] }) {
  const linhas = regioes.map((r) => resumo.find((x) => x.region.id === r.id)).filter((x) => x !== undefined);
  if (linhas.length === 0) return null;
  const teto = WEEKLY_SETS_REF.max * 1.25;
  return (
    <Card style={{ gap: space.sm }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <T variant="small" muted style={{ fontWeight: '600' }}>Como está hoje</T>
        <T variant="small" muted>{`séries/sem, ideal ${WEEKLY_SETS_REF.min} a ${WEEKLY_SETS_REF.max}`}</T>
      </Row>
      {linhas.map((l) => {
        const abaixo = l.status === 'fraco' || l.status === 'sem-dados';
        return (
          <Row key={l.region.id} style={{ gap: space.md }}>
            <T numberOfLines={1} style={{ width: 120, fontSize: 15, color: abaixo ? c.warn : c.text }}>{l.region.id === 'ombro' ? 'Ombro frente/lado' : l.region.id === 'ombro-posterior' ? 'Ombro trás' : l.region.nome}</T>
            <View style={{ flex: 1, height: 8, borderRadius: 4, backgroundColor: c.surfaceAlt, overflow: 'hidden' }}>
              <View style={{ position: 'absolute', left: `${(WEEKLY_SETS_REF.min / teto) * 100}%`, width: `${((WEEKLY_SETS_REF.max - WEEKLY_SETS_REF.min) / teto) * 100}%`, top: 0, bottom: 0, backgroundColor: theme.dark ? '#2A3245' : '#DCE1EA' }} />
              <View style={{ width: `${(Math.min(l.seriesPorSemana, teto) / teto) * 100}%`, height: 8, borderRadius: 4, backgroundColor: abaixo ? c.warn : c.accent }} />
            </View>
            <T variant="heading" style={{ width: 32, textAlign: 'right', fontSize: 15, color: abaixo ? c.warn : c.text }}>{fmt(l.seriesPorSemana)}</T>
          </Row>
        );
      })}
    </Card>
  );
}

/** Avatar do coach (apito) ao lado das respostas. */
function AvatarCoach() {
  return (
    <View style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: c.stage, alignItems: 'center', justifyContent: 'center' }}>
      <MaterialCommunityIcons name="whistle-outline" size={19} color="#fff" />
    </View>
  );
}

function Proposal({ m }: { m: CoachMessage }) {
  const [loading, setLoading] = useState<'' | 'aplicar' | 'recusar'>('');
  const [erro, setErro] = useState('');
  const p = m.proposta;
  if (!p) return null;
  const status = m.propostaStatus ?? 'pendente';

  async function agir(acao: 'aplicar' | 'recusar') {
    setErro('');
    setLoading(acao);
    try {
      await applyProposal(m.id, acao);
    } catch (e) {
      setErro(String((e as Error).message ?? e));
    } finally {
      setLoading('');
    }
  }

  return (
    <Card highlight={status === 'pendente'} style={{ gap: space.sm }}>
      <T variant="small" accent style={{ fontWeight: '700' }}>{`Proposta para o ${p.routineNome}`}</T>
      {p.adicionar.map((e) => (
        <View key={e.exerciseId}>
          <T variant="heading" style={{ fontSize: 16 }}>{`+ ${e.nome}`}</T>
          <T variant="small" muted>{`${e.seriesPrep ? `${e.seriesPrep} ${e.seriesPrep === 1 ? 'aquecimento' : 'aquecimentos'} + ` : ''}${e.seriesValidas} ${e.seriesValidas === 1 ? 'válida' : 'válidas'} de ${e.repsAlvo}`}</T>
        </View>
      ))}
      {p.removerExerciseIds.map((id) => (
        <T key={id} muted style={{ fontSize: 16 }}>{`− ${findExercise(id)?.nome ?? id}`}</T>
      ))}
      <T muted>{p.motivo}</T>
      {status === 'pendente' ? (
        <Row>
          <Button small title="Aplicar" loading={loading === 'aplicar'} disabled={!!loading} onPress={() => agir('aplicar')} style={{ flex: 1.4, height: 52 }} />
          <Button small variant="secondary" title="Agora não" loading={loading === 'recusar'} disabled={!!loading} onPress={() => agir('recusar')} style={{ flex: 1, height: 52 }} />
        </Row>
      ) : (
        <T variant="heading" accent={status === 'aplicada'} muted={status !== 'aplicada'}>
          {status === 'aplicada' ? 'Aplicada no treino e no relógio' : 'Você deixou para depois'}
        </T>
      )}
      {erro ? <T variant="small" tone="bad">{erro}</T> : null}
    </Card>
  );
}

export default function Coach() {
  const { pergunta } = useLocalSearchParams<{ pergunta?: string }>();
  const { user, profile } = useAuth();
  const { items: msgs } = useCoachMessages(user?.uid);
  const { items: sessions } = useSessions(user?.uid, 200);
  const resumo = useMemo(() => summarizeRegions(sessions), [sessions]);
  const [texto, setTexto] = useState('');
  const online = useOnline();
  const [enviando, setEnviando] = useState(false);
  // A pergunta só é gravada junto com a resposta (coachChat); até lá aparece daqui.
  const [pendente, setPendente] = useState('');
  const [erro, setErro] = useState('');
  const scroll = useRef<ScrollViewInstance>(null);

  // Vindo de "Montar plano para o ombro": deixa a pergunta pronta, sem enviar.
  useEffect(() => {
    if (pergunta) setTexto(pergunta);
  }, [pergunta]);

  async function enviar(t: string) {
    const msg = t.trim();
    if (!msg || enviando || !user) return;
    if (!(await garantirAutorizacaoIA(user.uid, profile))) return;
    setTexto('');
    setErro('');
    setEnviando(true);
    setPendente(msg);
    try {
      // A função salva a pergunta e a resposta juntas em coachMessages; a
      // lista atualiza sozinha pelo listener do Firestore.
      await askCoach(msg);
    } catch (e) {
      setErro(String((e as Error).message ?? e));
      setTexto(msg);
    } finally {
      setEnviando(false);
      setPendente('');
    }
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top']}>
      <ScreenStatusBar />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          ref={scroll}
          onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: true })}
          contentContainerStyle={{ padding: space.lg + 4, gap: space.lg }}
          keyboardShouldPersistTaps="handled"
        >
          <Row style={{ justifyContent: 'space-between', alignItems: 'flex-end', marginTop: space.lg }}>
            <View style={{ flex: 1, gap: 2 }}>
              <T muted>Lê seus treinos e a sua dieta</T>
              <T variant="title" style={{ fontSize: 32 }}>Coach</T>
            </View>
            {msgs.length ? (
              <Button
                small
                variant="secondary"
                title="Limpar"
                onPress={() =>
                  Alert.alert('Apagar a conversa?', 'As mudanças já aplicadas nos treinos continuam.', [
                    { text: 'Cancelar', style: 'cancel' },
                    { text: 'Apagar', style: 'destructive', onPress: () => user && clearCoach(user.uid).catch(() => {}) },
                  ])
                }
              />
            ) : null}
          </Row>
          {msgs.length === 0 ? <T muted style={{ fontSize: 16 }}>Sugere ajustes com base em estudos. Nada muda no treino sem você aprovar.</T> : null}
          {!online ? <SemInternet texto="O coach precisa de internet. O resto do app funciona normal." /> : null}

          {msgs.length === 0 ? (
            <View style={{ gap: space.sm }}>
              <T muted>Comece com uma destas:</T>
              {SUGESTOES.map((s) => (
                <Card key={s} onPress={() => enviar(s)} style={{ paddingVertical: space.md }}>
                  <T>{s}</T>
                </Card>
              ))}
            </View>
          ) : null}

          {msgs.map((m, i) => {
            if (m.papel === 'usuario') {
              return (
                <View key={m.id} style={{ alignSelf: 'flex-end', maxWidth: '85%', backgroundColor: c.accent, borderRadius: radius.lg, borderBottomRightRadius: 6, paddingHorizontal: space.lg, paddingVertical: space.md }}>
                  <T tone="onAccent" style={{ fontSize: 17 }}>{m.texto}</T>
                </View>
              );
            }
            const anterior = msgs[i - 1]?.papel === 'usuario' ? msgs[i - 1].texto : '';
            return (
              <Row key={m.id} style={{ alignItems: 'flex-start', gap: space.sm }}>
                <AvatarCoach />
                <View style={{ flex: 1, gap: space.sm }}>
                  <View style={{ backgroundColor: c.surface, borderWidth: 1, borderColor: c.border, borderRadius: radius.lg, borderTopLeftRadius: 6, padding: space.md, gap: space.xs }}>
                    {m.diagnostico ? <T muted style={{ fontSize: 15, lineHeight: 21 }}>{m.diagnostico}</T> : null}
                    <T style={{ fontSize: 16, lineHeight: 23 }}>{m.texto}</T>
                  </View>
                  <ComoEsta regioes={regioesDaConversa(anterior, m)} resumo={resumo} />
                  <Proposal m={m} />
                  {m.semEvidencia ? <SemEvidencia /> : null}
                </View>
              </Row>
            );
          })}
          {pendente ? (
            <View style={{ alignSelf: 'flex-end', maxWidth: '85%', backgroundColor: c.accent, borderRadius: radius.lg, borderBottomRightRadius: 6, paddingHorizontal: space.lg, paddingVertical: space.md, opacity: 0.7 }}>
              <T tone="onAccent" style={{ fontSize: 17 }}>{pendente}</T>
            </View>
          ) : null}
          {enviando ? <T muted>Lendo seus treinos…</T> : null}
          {erro ? <T variant="small" tone="bad">{erro}</T> : null}
        </ScrollView>

        <View style={{ paddingHorizontal: space.lg, paddingTop: space.sm, paddingBottom: BARRA_ABAS - 24, gap: space.sm }}>
          {msgs.length ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm }} keyboardShouldPersistTaps="handled">
              {SUGESTOES.slice(0, 4).map((x) => (
                <Pressable key={x} accessibilityRole="button" onPress={() => enviar(x)} disabled={enviando} style={({ pressed }) => ({ backgroundColor: c.surfaceAlt, borderRadius: radius.pill, paddingHorizontal: space.md, height: 36, justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}>
                  <T variant="small" style={{ fontWeight: '600' }}>{x}</T>
                </Pressable>
              ))}
            </ScrollView>
          ) : null}
          <Row style={{ backgroundColor: c.surface, borderWidth: 1, borderColor: c.border, borderRadius: radius.pill, paddingLeft: space.lg, paddingRight: 6, gap: space.sm }}>
            <TextInput
              value={texto}
              onChangeText={setTexto}
              placeholder="Pergunte ao coach"
              placeholderTextColor={c.textFaint}
              maxLength={500}
              style={[type.body, { flex: 1, minWidth: 0, fontSize: 17, color: c.text, height: 54 }]}
              onSubmitEditing={() => enviar(texto)}
              returnKeyType="send"
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Enviar"
              onPress={() => enviar(texto)}
              disabled={enviando || !texto.trim() || !online}
              style={{ backgroundColor: c.accent, borderRadius: 22, width: 44, height: 44, alignItems: 'center', justifyContent: 'center', opacity: enviando || !texto.trim() || !online ? 0.5 : 1 }}
            >
              <Ionicons name="arrow-up" size={22} color={c.onAccent} />
            </Pressable>
          </Row>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
