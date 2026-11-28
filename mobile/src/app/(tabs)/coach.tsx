import { useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, TextInput, View, type ScrollViewInstance } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Fontes, SemEvidencia } from '@/components/Fontes';
import { Button, Card, Row, T } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { applyProposal, askCoach } from '@/lib/api';
import { useCoachMessages } from '@/lib/db';
import { totalSeries } from '@/lib/format';
import type { CoachMessage } from '@/lib/types';
import { c, radius, space, type } from '@/theme/tokens';

const SUGESTOES = [
  'Quero desenvolver mais meu ombro',
  'Quais são meus pontos fracos?',
  'Minha carga travou no supino, o que faço?',
  'Monte uma semana mais equilibrada',
];

function Proposal({ m }: { m: CoachMessage }) {
  const [loading, setLoading] = useState(false);
  const p = m.proposta;
  if (!p) return null;
  const status = m.propostaStatus ?? 'pendente';
  return (
    <Card highlight={status === 'pendente'} style={{ marginTop: space.sm }}>
      <T variant="label" accent>{`Proposta para ${p.routineNome}`}</T>
      {p.adicionar.map((e) => (
        <T key={e.exerciseId}>{`+ ${e.nome} · ${totalSeries(e)} séries · ${e.repsAlvo} reps`}</T>
      ))}
      {p.removerExerciseIds.map((id) => (
        <T key={id} muted>{`− ${id}`}</T>
      ))}
      <T variant="small" muted>{p.motivo}</T>
      <Fontes ids={p.fontes} titulo="Base da proposta" />
      {status === 'pendente' ? (
        <Button
          title="Aplicar no treino"
          loading={loading}
          onPress={async () => {
            setLoading(true);
            try {
              await applyProposal(m.id);
            } finally {
              setLoading(false);
            }
          }}
        />
      ) : (
        <T variant="small" accent>{status === 'aplicada' ? 'Aplicada no treino e no relógio' : 'Recusada'}</T>
      )}
    </Card>
  );
}

export default function Coach() {
  const { user } = useAuth();
  const { items: msgs } = useCoachMessages(user?.uid);
  const [texto, setTexto] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState('');
  const scroll = useRef<ScrollViewInstance>(null);

  async function enviar(t: string) {
    const msg = t.trim();
    if (!msg || enviando) return;
    setTexto('');
    setErro('');
    setEnviando(true);
    try {
      // A função salva a pergunta e a resposta em coachMessages; a lista
      // atualiza sozinha pelo listener do Firestore.
      await askCoach(msg);
    } catch (e) {
      setErro(String((e as Error).message ?? e));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top']}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={{ paddingHorizontal: space.lg, paddingTop: space.lg }}>
          <T variant="title">Coach</T>
          <T variant="small" muted>Responde só com base em estudos científicos e nos seus treinos. Cada resposta mostra as fontes.</T>
        </View>

        <ScrollView
          ref={scroll}
          onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: true })}
          contentContainerStyle={{ padding: space.lg, gap: space.md }}
        >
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

          {msgs.map((m) =>
            m.papel === 'usuario' ? (
              <View key={m.id} style={{ alignSelf: 'flex-end', maxWidth: '85%', backgroundColor: c.accent, borderRadius: radius.lg, padding: space.md }}>
                <T style={{ color: c.onAccent }}>{m.texto}</T>
              </View>
            ) : (
              <View key={m.id} style={{ alignSelf: 'stretch', gap: space.sm }}>
                {m.diagnostico ? (
                  <Card>
                    <T variant="label" muted>Diagnóstico</T>
                    <T>{m.diagnostico}</T>
                  </Card>
                ) : null}
                <T>{m.texto}</T>
                {m.semEvidencia ? <SemEvidencia /> : <Fontes ids={m.fontes} />}
                <Proposal m={m} />
              </View>
            ),
          )}
          {enviando ? <T muted>Analisando seus treinos…</T> : null}
          {erro ? <T variant="small" style={{ color: c.bad }}>{erro}</T> : null}
        </ScrollView>

        <Row style={{ padding: space.md, borderTopWidth: 1, borderTopColor: c.border }}>
          <TextInput
            value={texto}
            onChangeText={setTexto}
            placeholder="O que você quer melhorar?"
            placeholderTextColor={c.textFaint}
            style={[type.body, { flex: 1, color: c.text, backgroundColor: c.surface, borderRadius: radius.pill, paddingHorizontal: space.lg, height: 44 }]}
            onSubmitEditing={() => enviar(texto)}
            returnKeyType="send"
          />
          <Pressable onPress={() => enviar(texto)} style={{ backgroundColor: c.accent, borderRadius: radius.pill, height: 44, paddingHorizontal: space.lg, justifyContent: 'center' }}>
            <T style={{ color: c.onAccent, fontWeight: '700' }}>Enviar</T>
          </Pressable>
        </Row>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
