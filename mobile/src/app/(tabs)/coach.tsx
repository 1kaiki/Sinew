import Ionicons from '@expo/vector-icons/Ionicons';
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, TextInput, View, type ScrollViewInstance } from 'react-native';
import { Alert } from '@/lib/alert';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BodyPair } from '@/components/BodyMap';
import { Fontes, SemEvidencia } from '@/components/Fontes';
import { Button, Card, Row, ScreenStatusBar, Stage, T } from '@/components/ui';
import { findExercise } from '@/data/exercises';
import { useAuth } from '@/lib/auth';
import { applyProposal, askCoach } from '@/lib/api';
import { regionOfGroup, regionParts, REGIONS, statusColor, summarizeRegions, type Region, type RegionSummary } from '@/lib/body';
import { clearCoach, useCoachMessages, useSessions } from '@/lib/db';
import { slug } from '@/lib/format';
import type { CoachMessage, Sex } from '@/lib/types';
import { body, c, radius, space, type } from '@/theme/tokens';

// Coach (docs/telas/13-Coach.png). A IA responde só com base na base de
// evidências e nos treinos do usuário (functions/src/coach.ts). Mudança de
// treino só acontece se o usuário tocar em "Aplicar no treino".

const SUGESTOES = [
  'Quero desenvolver mais meu ombro',
  'Quais são meus pontos fracos?',
  'Minha carga travou no supino, o que faço?',
  'Monte uma semana mais equilibrada',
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
function ComoEsta({ regioes, resumo, sexo }: { regioes: Region[]; resumo: RegionSummary[]; sexo?: Sex }) {
  const linhas = regioes.map((r) => resumo.find((x) => x.region.id === r.id)).filter((x) => x !== undefined);
  if (linhas.length === 0) return null;
  const cor = (s: RegionSummary) => (s.status === 'sem-dados' ? body.stage.abaixo : statusColor(s.status, body.stage));
  const pinta = (side: 'front' | 'back') => linhas.flatMap((l) => regionParts(l.region, side, cor(l)));
  return (
    <Stage style={{ paddingVertical: space.lg }}>
      <Row>
        <BodyPair sexo={sexo} scale={0.26} gap={0} front={pinta('front')} back={pinta('back')} />
        <View style={{ flex: 1, gap: space.sm }}>
          <T variant="label" tone="stageMuted" style={{ fontSize: 13 }}>Como está hoje</T>
          {linhas.map((l) => (
            <Row key={l.region.id} style={{ justifyContent: 'space-between' }}>
              <T tone="stage" numberOfLines={1} style={{ flex: 1 }}>{l.region.id === 'ombro' ? 'Ombro (frente/lado)' : l.region.id === 'ombro-posterior' ? 'Ombro (trás)' : l.region.nome}</T>
              <T variant="heading" style={{ color: cor(l) }}>{`${fmt(l.seriesPorSemana)}/sem`}</T>
            </Row>
          ))}
        </View>
      </Row>
    </Stage>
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
      <T variant="label" accent style={{ fontSize: 14 }}>{`Proposta para o ${p.routineNome}`}</T>
      {p.adicionar.map((e) => (
        <T key={e.exerciseId} style={{ fontSize: 16 }}>
          <T variant="heading" style={{ fontSize: 16 }}>{`+ ${e.nome}`}</T>
          {` · ${e.seriesPrep}+${e.seriesValidas} séries · ${e.repsAlvo} reps`}
        </T>
      ))}
      {p.removerExerciseIds.map((id) => (
        <T key={id} muted style={{ fontSize: 16 }}>{`− ${findExercise(id)?.nome ?? id}`}</T>
      ))}
      <T muted>{p.motivo}</T>
      <Fontes ids={p.fontes} titulo="Base da proposta" />
      {status === 'pendente' ? (
        <Row>
          <Button small title="Aplicar no treino" loading={loading === 'aplicar'} disabled={!!loading} onPress={() => agir('aplicar')} style={{ flex: 1.4, height: 52 }} />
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
    if (!msg || enviando) return;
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
          <View style={{ gap: 2, marginTop: space.lg }}>
            <Row style={{ justifyContent: 'space-between' }}>
              <T variant="title" style={{ fontSize: 34 }}>Coach</T>
              {msgs.length ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={() =>
                    Alert.alert('Apagar a conversa?', 'As mudanças já aplicadas nos treinos continuam.', [
                      { text: 'Cancelar', style: 'cancel' },
                      { text: 'Apagar', style: 'destructive', onPress: () => user && clearCoach(user.uid).catch(() => {}) },
                    ])
                  }
                >
                  <T muted>Limpar</T>
                </Pressable>
              ) : null}
            </Row>
            <T muted style={{ fontSize: 16 }}>Lê seus treinos e sugere ajustes com base em estudos. Você aprova tudo.</T>
          </View>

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
              <View key={m.id} style={{ alignSelf: 'stretch', gap: space.md }}>
                <ComoEsta regioes={regioesDaConversa(anterior, m)} resumo={resumo} sexo={profile?.sexo} />
                {m.diagnostico ? <T muted style={{ fontSize: 16, lineHeight: 23 }}>{m.diagnostico}</T> : null}
                <T style={{ fontSize: 17, lineHeight: 25 }}>{m.texto}</T>
                <Proposal m={m} />
                {m.semEvidencia ? <SemEvidencia /> : <Fontes ids={m.fontes} />}
              </View>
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

        <Row style={{ paddingHorizontal: space.lg, paddingVertical: space.md, gap: space.md }}>
          <TextInput
            value={texto}
            onChangeText={setTexto}
            placeholder="O que você quer melhorar?"
            placeholderTextColor={c.textFaint}
            maxLength={500}
            style={[type.body, { flex: 1, minWidth: 0, fontSize: 17, color: c.text, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border, borderRadius: radius.pill, paddingHorizontal: space.xl, height: 56 }]}
            onSubmitEditing={() => enviar(texto)}
            returnKeyType="send"
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Enviar"
            onPress={() => enviar(texto)}
            disabled={enviando || !texto.trim()}
            style={{ backgroundColor: c.accent, borderRadius: 30, width: 60, height: 60, alignItems: 'center', justifyContent: 'center', opacity: enviando || !texto.trim() ? 0.5 : 1 }}
          >
            <Ionicons name="arrow-forward" size={26} color={c.onAccent} />
          </Pressable>
        </Row>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
