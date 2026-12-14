import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { useKeepAwake } from 'expo-keep-awake';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Modal, Pressable, ScrollView, View } from 'react-native';
import { Alert } from '@/lib/alert';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { FotoFundo, Miniatura } from '@/components/Foto';
import { porExercicio } from '@/components/SessionParts';
import { Button, Card, Row, ScreenStatusBar, Stepper, T } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { CargaVisual } from '@/components/CargaVisual';
import { montagem } from '@/lib/anilhas';
import { fotoDoExercicio, fotoDoTreino } from '@/lib/fotos';
import { saveSession, useRoutines, useSessions } from '@/lib/db';
import { formatCarga, formatDuration, formatKg, formatVolume } from '@/lib/format';
import { clearPending, loadPending, savePending } from '@/lib/pending';
import { cargaTotal, estimate1RM, MAX_REPS_FOR_1RM, passoCarga } from '@/lib/stats';
import type { Session, SessionSet } from '@/lib/types';
import { plan, type Planned } from '@/lib/workout';
import { ultimaVez } from '@/lib/routines';
import { MUSCLE_LABEL } from '@/data/exercises';
import { c, radius, space } from '@/theme/tokens';

// Treino pelo celular (estilo A+D: foto do exercício no topo, tabela de
// séries, barra de descanso e o próximo exercício embaixo): o mesmo fluxo do relógio.
// Estados: pronto -> em série -> confirmar -> descanso -> pronto (próxima).
// Cada série confirmada é salva no aparelho (lib/pending.ts).

type Phase = 'pronto' | 'serie' | 'confirmar' | 'descanso' | 'fim';

/** Treino com menos de 2 minutos: provável teste, pergunta antes de salvar. REGRA DO APP. */
const TREINO_CURTO_MS = 2 * 60 * 1000;

function useNow(active: boolean) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, [active]);
  return now;
}

/** Botão redondo de 44 sobre a foto (encerrar, trocar exercício). */
function BotaoRedondo({ icone, rotulo, onPress, cor = c.text }: { icone: 'close' | 'swap-horizontal'; rotulo: string; onPress: () => void; cor?: string }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={rotulo}
      onPress={onPress}
      style={({ pressed }) => ({ width: 44, height: 44, borderRadius: 22, borderWidth: 1, borderColor: 'rgba(255,255,255,0.18)', backgroundColor: 'rgba(7,9,15,0.5)', alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}
    >
      <Ionicons name={icone} size={22} color={cor} />
    </Pressable>
  );
}

function Etiqueta({ texto, azul }: { texto: string; azul?: boolean }) {
  return (
    <View style={{ height: 30, justifyContent: 'center', paddingHorizontal: 12, borderRadius: radius.pill, backgroundColor: azul ? c.accent : 'rgba(255,255,255,0.10)' }}>
      <T variant="small" style={{ color: azul ? '#fff' : '#C9D0E0', fontWeight: azul ? '600' : '400' }}>{texto}</T>
    </View>
  );
}

/**
 * Uma linha da tabela de séries: número (A = aquecimento), carga, reps e o
 * círculo de check. Feita: check cheio (azul na válida, cinza no
 * aquecimento). Agora: contorno azul. Tocar numa feita volta nela para corrigir.
 */
function LinhaSerie({ rotulo, kg, reps, estado, onPress }: { rotulo: string; kg: string; reps: string; estado: 'feita' | 'aquec' | 'agora' | 'futura'; onPress?: () => void }) {
  const agora = estado === 'agora';
  const feita = estado === 'feita' || estado === 'aquec';
  const campo = {
    flex: 1,
    height: 44,
    borderRadius: 22,
    backgroundColor: c.surfaceAlt,
    borderWidth: agora ? 1.5 : 1,
    borderColor: agora ? c.accent : 'transparent',
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  };
  const corTexto = agora ? c.text : feita ? c.textMuted : '#C9D0E0';
  return (
    <Pressable disabled={!onPress} onPress={onPress} accessibilityRole={onPress ? 'button' : undefined} accessibilityLabel={onPress ? `Corrigir série ${rotulo}` : undefined} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingHorizontal: 2, opacity: pressed ? 0.7 : 1 })}>
      <T variant="heading" style={{ width: 32, textAlign: 'center', fontSize: 15, color: agora ? c.accentText : c.textFaint }}>{agora ? '●' : rotulo}</T>
      <View style={campo}><T variant="heading" style={{ fontSize: 16, color: corTexto }}>{kg}</T></View>
      <View style={campo}><T variant="heading" style={{ fontSize: 16, color: corTexto }}>{reps}</T></View>
      <View
        style={{
          width: 44,
          height: 44,
          borderRadius: 22,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: estado === 'feita' ? c.accent : estado === 'aquec' ? '#3A4256' : 'transparent',
          borderWidth: feita ? 0 : agora ? 1.5 : 1,
          borderColor: agora ? c.accent : 'rgba(255,255,255,0.14)',
        }}
      >
        <Ionicons name="checkmark" size={20} color={feita ? '#fff' : agora ? c.accentText : '#4A5368'} />
      </View>
    </Pressable>
  );
}

/** Barra do tempo (em série, descanso) com o fio de progresso embaixo e −15/+15 no descanso. */
function BarraTempo({ cor, titulo, tempo, frac, onMenos, onMais }: { cor: string; titulo: string; tempo: string; frac: number; onMenos?: () => void; onMais?: () => void }) {
  const botao = (texto: string, fn: () => void) => (
    <Pressable accessibilityRole="button" accessibilityLabel={texto === '−15s' ? 'Menos 15 segundos' : 'Mais 15 segundos'} onPress={fn} style={({ pressed }) => ({ height: 44, paddingHorizontal: 12, borderRadius: 22, backgroundColor: '#232B3D', justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}>
      <T style={{ fontSize: 14 }}>{texto}</T>
    </Pressable>
  );
  return (
    <View style={{ height: 64, borderRadius: 32, backgroundColor: c.surface, overflow: 'hidden', flexDirection: 'row', alignItems: 'center', paddingLeft: space.lg + 4, paddingRight: space.sm, gap: 6 }}>
      <View style={{ position: 'absolute', left: 0, bottom: 0, height: 3, width: `${Math.max(0, Math.min(1, frac)) * 100}%`, backgroundColor: cor }} />
      <T variant="heading" style={{ flex: 1, color: cor, fontSize: 16 }}>{titulo}</T>
      {onMenos ? botao('−15s', onMenos) : null}
      <T variant="big" style={{ minWidth: 72, textAlign: 'center', fontSize: 26 }}>{tempo}</T>
      {onMais ? botao('+15s', onMais) : null}
    </View>
  );
}

/** Melhor série válida (maior 1RM estimado) entre as dadas. */
function melhor(sets: SessionSet[]) {
  return sets
    .filter((x) => x.tipo === 'valida' && x.reps <= MAX_REPS_FOR_1RM)
    .reduce<SessionSet | undefined>((a, x) => (!a || estimate1RM(cargaTotal(x), x.reps) > estimate1RM(cargaTotal(a), a.reps) ? x : a), undefined);
}

/** Séries de cada exercício que ainda faltam, na ordem do treino. */
function pendentes(passos: Planned[], feitas: Record<number, SessionSet>) {
  const porEx = new Map<number, { ex: Planned['ex']; total: number; faltam: number[] }>();
  passos.forEach((p, j) => {
    const g = porEx.get(p.exIndex) ?? { ex: p.ex, total: p.total, faltam: [] };
    if (!feitas[j]) g.faltam.push(j);
    porEx.set(p.exIndex, g);
  });
  return [...porEx.entries()].map(([exIndex, g]) => ({ exIndex, ...g }));
}

/**
 * Próxima série depois de confirmar: a seguinte do mesmo exercício; se ele
 * acabou, o primeiro exercício (na ordem do treino) que ainda tem série.
 */
function proximaSerie(passos: Planned[], feitas: Record<number, SessionSet>, exIndex: number) {
  const lista = pendentes(passos, feitas);
  const mesmo = lista.find((g) => g.exIndex === exIndex && g.faltam.length);
  return (mesmo ?? lista.find((g) => g.faltam.length))?.faltam[0];
}

/** Lista para escolher o próximo exercício (máquina ocupada, por exemplo). */
function EscolherExercicio({
  visible,
  passos,
  feitas,
  atual,
  onEscolher,
  onClose,
}: {
  visible: boolean;
  passos: Planned[];
  feitas: Record<number, SessionSet>;
  atual: number;
  onEscolher: (j: number) => void;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  const lista = pendentes(passos, feitas);
  const faltando = lista.filter((g) => g.faltam.length);
  const feitos = lista.length - faltando.length;
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable accessibilityLabel="Fechar" onPress={onClose} style={{ flex: 1, backgroundColor: 'rgba(5,8,18,0.6)' }} />
      <View style={{ backgroundColor: c.stage2, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, paddingTop: space.lg, paddingBottom: insets.bottom + space.md, maxHeight: '80%' }}>
        <View style={{ paddingHorizontal: space.xl, gap: 2, marginBottom: space.md }}>
          <T variant="title" tone="stage" style={{ fontSize: 24 }}>Escolher exercício</T>
          <T tone="stageMuted">{feitos ? `Faltam ${faltando.length}. ${feitos} já ${feitos === 1 ? 'foi feito' : 'foram feitos'}.` : 'Faça na ordem que a academia deixar.'}</T>
        </View>
        <ScrollView contentContainerStyle={{ paddingHorizontal: space.lg, gap: space.sm }}>
          {faltando.map((g) => {
            const agora = g.exIndex === atual;
            const comecado = g.faltam.length < g.total;
            return (
              <Pressable
                key={g.exIndex}
                accessibilityRole="button"
                onPress={() => onEscolher(g.faltam[0])}
                style={({ pressed }) => ({
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: space.md,
                  minHeight: 64,
                  paddingHorizontal: space.lg,
                  paddingVertical: space.md,
                  borderRadius: radius.lg,
                  backgroundColor: agora ? '#22305A' : '#232C44',
                  borderWidth: agora ? 1.5 : 0,
                  borderColor: c.accent,
                  opacity: pressed ? 0.7 : 1,
                })}
              >
                <View style={{ flex: 1, gap: 2 }}>
                  <T variant="heading" tone="stage" numberOfLines={2}>{g.ex.nome}</T>
                  <T variant="small" tone="stageMuted">
                    {comecado ? `Faltam ${g.faltam.length} de ${g.total} séries` : `${g.total} séries, ${MUSCLE_LABEL[g.ex.grupo].toLowerCase()}`}
                  </T>
                </View>
                {agora ? (
                  <T variant="small" style={{ color: '#8FA6FF', fontWeight: '700' }}>Agora</T>
                ) : (
                  <Ionicons name="chevron-forward" size={20} color={c.stageMuted} />
                )}
              </Pressable>
            );
          })}
        </ScrollView>
        <View style={{ paddingHorizontal: space.lg, paddingTop: space.md }}>
          <Button variant="stage" title="Continuar neste" onPress={onClose} />
        </View>
      </View>
    </Modal>
  );
}

/**
 * Tela entre um exercício e outro: confirma que o exercício acabou, mostra as
 * séries feitas (e a melhor contra a última vez) e pede para escolher o
 * próximo entre os que faltam. O descanso continua correndo no topo.
 */
function ExercicioConcluido({
  nome,
  feitasDoEx,
  antes,
  passos,
  feitas,
  sugerido,
  descansoSeg,
  onEscolher,
  onEncerrar,
}: {
  nome: string;
  feitasDoEx: SessionSet[];
  antes?: SessionSet;
  passos: Planned[];
  feitas: Record<number, SessionSet>;
  sugerido?: number;
  descansoSeg: number;
  onEscolher: (j: number) => void;
  onEncerrar: () => void;
}) {
  const faltando = pendentes(passos, feitas).filter((g) => g.faltam.length);
  const feitos = pendentes(passos, feitas).length - faltando.length;
  const top = melhor(feitasDoEx);
  const subiu = top && antes ? estimate1RM(cargaTotal(top), top.reps) - estimate1RM(cargaTotal(antes), antes.reps) : 0;
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.stage }}>
      <ScreenStatusBar dark />
      <ScrollView contentContainerStyle={{ padding: space.lg + 4, gap: space.lg }}>
        <Row style={{ justifyContent: 'space-between' }}>
          <T tone="stageMuted">{`${feitos} de ${feitos + faltando.length} exercícios feitos`}</T>
          <T variant="heading" tone="stage">{descansoSeg > 0 ? `Descanso ${formatDuration(descansoSeg)}` : 'Descanso acabou'}</T>
        </Row>

        <View style={{ alignItems: 'center', gap: space.sm, paddingVertical: space.md }}>
          <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: c.good, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="checkmark" size={36} color="#fff" />
          </View>
          <T tone="stageMuted">Exercício concluído</T>
          <T variant="title" tone="stage" center style={{ fontSize: 28 }}>{nome}</T>
        </View>

        <View style={{ backgroundColor: c.stage2, borderRadius: radius.xl, padding: space.lg, gap: space.sm }}>
          {feitasDoEx.map((x, k) => (
            <Row key={k} style={{ justifyContent: 'space-between' }}>
              <T tone="stageMuted">{x.tipo === 'prep' ? 'Aquecimento' : 'Válida'}</T>
              <T variant="heading" tone="stage">{`${formatCarga(x.cargaKg, x.porLado)} × ${x.reps}`}</T>
            </Row>
          ))}
          {top ? (
            <T variant="small" style={{ color: subiu > 0 ? '#5FD39A' : c.stageMuted, marginTop: space.xs }}>
              {antes
                ? subiu > 0
                  ? `Melhor série acima da última vez (${formatCarga(antes.cargaKg, antes.porLado)} × ${antes.reps}).`
                  : `Última vez: ${formatCarga(antes.cargaKg, antes.porLado)} × ${antes.reps}.`
                : 'Primeira vez com esse exercício: essa vira a referência.'}
            </T>
          ) : null}
        </View>

        {faltando.length ? (
          <View style={{ gap: space.sm }}>
            <T variant="big" tone="stage" style={{ fontSize: 22 }}>Qual o próximo?</T>
            {faltando.map((g) => {
              const sug = sugerido !== undefined && g.faltam.includes(sugerido);
              const comecado = g.faltam.length < g.total;
              return (
                <Pressable
                  key={g.exIndex}
                  accessibilityRole="button"
                  onPress={() => onEscolher(g.faltam[0])}
                  style={({ pressed }) => ({
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: space.md,
                    minHeight: 64,
                    paddingHorizontal: space.lg,
                    paddingVertical: space.md,
                    borderRadius: radius.lg,
                    backgroundColor: sug ? '#22305A' : c.stage2,
                    borderWidth: sug ? 1.5 : 0,
                    borderColor: c.accent,
                    opacity: pressed ? 0.7 : 1,
                  })}
                >
                  <View style={{ flex: 1, gap: 2 }}>
                    <T variant="heading" tone="stage" numberOfLines={2}>{g.ex.nome}</T>
                    <T variant="small" tone="stageMuted">
                      {comecado ? `Faltam ${g.faltam.length} de ${g.total} séries` : `${g.total} séries, ${MUSCLE_LABEL[g.ex.grupo].toLowerCase()}`}
                    </T>
                  </View>
                  {sug ? <T variant="small" style={{ color: '#8FA6FF', fontWeight: '700' }}>Na ordem</T> : <Ionicons name="chevron-forward" size={20} color={c.stageMuted} />}
                </Pressable>
              );
            })}
          </View>
        ) : null}

        <Button variant="ghost" title="Encerrar o treino aqui" onPress={onEncerrar} />
      </ScrollView>
    </SafeAreaView>
  );
}

function Resumo({
  routineNome,
  sets,
  inicio,
  fim,
  anteriores,
  onSalvar,
  salvando,
  faltaram,
}: {
  faltaram: string[];
  routineNome: string;
  sets: SessionSet[];
  inicio: number;
  fim: number;
  anteriores: Session[];
  onSalvar: () => void;
  salvando: boolean;
}) {
  const grupos = porExercicio(sets);
  const emSerie = sets.reduce((a, x) => a + (x.fim - x.inicio) / 1000, 0);
  const total = (fim - inicio) / 1000;
  const volume = sets.reduce((a, s) => a + cargaTotal(s) * s.reps, 0);

  // Recorde: 1RM estimado da melhor série de hoje acima de tudo o que já foi feito no exercício.
  const recordes = grupos
    .map((g) => {
      const hoje = melhor(g.sets);
      if (!hoje) return null;
      const antes = melhor(anteriores.flatMap((s) => s.sets.filter((x) => x.exerciseId === hoje.exerciseId)));
      if (!antes) return null;
      const ganho = estimate1RM(cargaTotal(hoje), hoje.reps) - estimate1RM(cargaTotal(antes), antes.reps);
      return ganho > 0 ? { set: hoje, ganho } : null;
    })
    .filter((r) => r !== null)
    .sort((a, b) => b.ganho - a.ganho);

  const insets = useSafeAreaInsets();
  const descartar = () =>
    Alert.alert('Descartar treino?', 'As séries de hoje não serão salvas.', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Descartar',
        style: 'destructive',
        onPress: async () => {
          await clearPending();
          router.back();
        },
      },
    ]);
  const quando = `${new Date(inicio).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'short' })} · das ${new Date(inicio).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })} às ${new Date(fim).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`;
  const caixa = { flex: 1, paddingLeft: space.lg, gap: 2 } as const;

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <ScreenStatusBar dark />
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: space.lg }}>
        <FotoFundo uri={fotoDoTreino(sets)} altura={insets.top + 330}>
          <View style={{ position: 'absolute', left: space.lg + 4, right: space.lg + 4, bottom: space.lg, gap: 6 }}>
            <Row style={{ alignSelf: 'flex-start', gap: 6, backgroundColor: c.good, borderRadius: radius.pill, paddingHorizontal: 12, height: 30 }}>
              <Ionicons name="checkmark" size={16} color="#04150D" />
              <T variant="small" style={{ color: '#04150D', fontWeight: '700' }}>Treino concluído</T>
            </Row>
            <T variant="hero" style={{ fontSize: routineNome.length > 6 ? 40 : 52, lineHeight: routineNome.length > 6 ? 46 : 58, letterSpacing: -1.6 }} numberOfLines={1}>{routineNome}</T>
            <T style={{ color: '#C9D0E0' }}>{quando}</T>
          </View>
        </FotoFundo>

        <View style={{ paddingHorizontal: space.lg + 4, paddingTop: space.md, gap: space.md }}>
          <Row style={{ height: 78, borderRadius: radius.xl, backgroundColor: c.surface, borderWidth: 1, borderColor: 'rgba(255,255,255,0.06)', gap: 0 }}>
            <View style={caixa}>
              <T variant="big" style={{ fontWeight: '800' }}>{formatDuration(total)}</T>
              <T variant="small" muted>na academia</T>
            </View>
            <View style={[caixa, { borderLeftWidth: 1, borderLeftColor: c.border }]}>
              <T variant="big" style={{ fontWeight: '800' }}>{String(sets.length)}</T>
              <T variant="small" muted>séries</T>
            </View>
            <View style={[caixa, { borderLeftWidth: 1, borderLeftColor: c.border }]}>
              <T variant="big" style={{ fontWeight: '800' }}>{formatVolume(volume)}</T>
              <T variant="small" muted>levantados</T>
            </View>
          </Row>

          {recordes.length ? (
            <Row style={{ backgroundColor: 'rgba(47,91,255,0.16)', borderWidth: 1, borderColor: 'rgba(47,91,255,0.4)', borderRadius: radius.xl, padding: space.lg }}>
              <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: c.accent, alignItems: 'center', justifyContent: 'center' }}>
                <Ionicons name="trophy-outline" size={20} color="#fff" />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <T variant="heading">{recordes.length === 1 ? `Recorde no ${recordes[0].set.nome.toLowerCase()}` : `${recordes.length} recordes hoje`}</T>
                <T variant="small" style={{ color: '#C9D0E0' }}>
                  {recordes.length === 1
                    ? `${formatCarga(recordes[0].set.cargaKg, recordes[0].set.porLado)} × ${recordes[0].set.reps}. O 1RM estimado subiu ${recordes[0].ganho.toFixed(1).replace('.', ',')} kg.`
                    : recordes.map((r) => r.set.nome).join(', ')}
                </T>
              </View>
            </Row>
          ) : null}

          {faltaram.length ? (
            <Card style={{ gap: space.xs }}>
              <T variant="heading">{faltaram.length === 1 ? 'Ficou um exercício de fora' : `Ficaram ${faltaram.length} exercícios de fora`}</T>
              <T muted>{faltaram.join(', ')}</T>
            </Card>
          ) : null}

          <Row style={{ justifyContent: 'space-between', marginTop: space.xs }}>
            <T variant="heading" style={{ fontSize: 18 }}>Exercícios</T>
            <T muted variant="small">{`${Math.round(emSerie / 60)} min em série, ${Math.round(Math.max(0, total - emSerie) / 60)} descansando`}</T>
          </Row>
          {grupos.map((g, k) => {
            const m = melhor(g.sets) ?? g.sets[g.sets.length - 1];
            const recorde = recordes.some((r) => r.set.exerciseId === m.exerciseId);
            return (
              <Row key={`${g.nome}-${k}`} style={{ gap: space.md }}>
                <Miniatura uri={fotoDoExercicio(m.exerciseId)} />
                <View style={{ flex: 1, gap: 2 }}>
                  <T style={{ fontWeight: '500' }} numberOfLines={1}>{g.nome}</T>
                  <T variant="small" muted>{`${g.sets.length} ${g.sets.length === 1 ? 'série' : 'séries'}`}</T>
                </View>
                <T variant="heading" style={{ fontSize: 15, color: recorde ? c.accentText : '#C9D0E0' }}>{`${recorde ? '↑ ' : ''}${formatCarga(m.cargaKg, m.porLado)} × ${m.reps}`}</T>
              </Row>
            );
          })}
        </View>
      </ScrollView>
      <Row style={{ paddingHorizontal: space.lg + 4, paddingTop: space.sm, paddingBottom: Math.max(insets.bottom, space.md), gap: space.sm, backgroundColor: c.bg }}>
        <Pressable
          accessibilityRole="button"
          onPress={descartar}
          style={({ pressed }) => ({ height: 56, paddingHorizontal: space.xl, borderRadius: radius.pill, borderWidth: 1, borderColor: 'rgba(255,107,107,0.45)', justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}
        >
          <T variant="heading" style={{ color: c.bad, fontSize: 16 }}>Descartar</T>
        </Pressable>
        <Button title="Salvar treino" onPress={onSalvar} loading={salvando} disabled={sets.length === 0} style={{ flex: 1 }} />
      </Row>
    </View>
  );
}

/** O exercício tem desenho de montagem (barra, halter, máquina, peso do corpo)? */
const temDesenho = (exerciseId: string) => montagem(exerciseId, 0).tipo !== 'simples';

export default function Treinar() {
  useKeepAwake();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useAuth();
  const insets = useSafeAreaInsets();
  const { items: routines, loading } = useRoutines(user?.uid);
  const { items: anteriores } = useSessions(user?.uid, 100);
  const routine = routines.find((r) => r.id === id);
  const passos = useMemo(() => plan(routine?.exercicios ?? []), [routine]);

  const [inicio, setInicio] = useState(Date.now());
  const [fim, setFim] = useState(0);
  const [i, setI] = useState(0);
  const [phase, setPhase] = useState<Phase>('pronto');
  const [serieInicio, setSerieInicio] = useState(0);
  const [serieFim, setSerieFim] = useState(0);
  const [descansoFim, setDescansoFim] = useState(0);
  const [descansoTotal, setDescansoTotal] = useState(0);
  const [carga, setCarga] = useState(0);
  const [reps, setReps] = useState(0);
  const [feitas, setFeitas] = useState<Record<number, SessionSet>>({});
  const [salvando, setSalvando] = useState(false);
  const [restaurado, setRestaurado] = useState(false);
  const [escolher, setEscolher] = useState(false);
  /** Exercício que acabou de ser concluído (mostra a tela de escolher o próximo). */
  const [concluido, setConcluido] = useState<number | null>(null);
  const avisou = useRef(false);
  const avisouFim = useRef(false);
  const now = useNow(phase !== 'fim');

  const passo = passos[i];
  // Última vez que esse exercício foi feito nessa posição (em qualquer treino).
  const antesAgora = useMemo(() => {
    if (!passo) return undefined;
    const posicao = passo.tipo === 'prep' ? passo.setIndex : passo.setIndex - passo.ex.seriesPrep;
    return ultimaVez(anteriores, passo.ex.exerciseId, passo.tipo, posicao);
  }, [passo, anteriores]);
  const difereDaMeta = !!antesAgora && passo && (antesAgora.cargaKg !== passo.meta.cargaKg || antesAgora.reps !== passo.meta.reps);
  const sets = useMemo(() => Object.keys(feitas).map(Number).sort((a, b) => a - b).map((k) => feitas[k]), [feitas]);

  // Retoma um treino que ficou pela metade neste aparelho.
  useEffect(() => {
    if (!routine || restaurado) return;
    setRestaurado(true);
    loadPending().then((p) => {
      if (!p || p.routineId !== routine.id || Object.keys(p.feitas).length === 0) return;
      setInicio(p.inicio);
      setFeitas(p.feitas);
      setI(Math.min(p.passo, Math.max(0, passos.length - 1)));
    });
  }, [routine, restaurado, passos.length]);

  useEffect(() => {
    if (!passo) return;
    const ja = feitas[i];
    // Sem série feita agora: repete a última vez desse exercício (em qualquer
    // treino, na mesma posição); se nunca fez, usa a meta do treino.
    const posicao = passo.tipo === 'prep' ? passo.setIndex : passo.setIndex - passo.ex.seriesPrep;
    const antes = ultimaVez(anteriores, passo.ex.exerciseId, passo.tipo, posicao);
    setCarga(ja?.cargaKg ?? antes?.cargaKg ?? passo.meta.cargaKg);
    setReps(ja?.reps ?? antes?.reps ?? passo.meta.reps);
    // Depende do passo (ao trocar de série) e de quando o histórico chega do servidor.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [passo, i, anteriores.length]);

  // Avisa 10 s antes e no fim do descanso, depois volta para "pronto".
  useEffect(() => {
    if (phase !== 'descanso') return;
    const falta = (descansoFim - now) / 1000;
    if (falta <= 10 && !avisou.current) {
      avisou.current = true;
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
    }
    // O tempo acabou: vibra uma vez e continua no descanso, contando o tempo a
    // mais, até a pessoa apertar "Iniciar série".
    if (falta <= 0 && !avisouFim.current) {
      avisouFim.current = true;
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    }
  }, [now, phase, descansoFim]);

  if (!routine) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: c.stage, padding: space.xl }}>
        <ScreenStatusBar dark />
        <T tone="stageMuted">{loading ? 'Carregando…' : 'Treino não encontrado.'}</T>
      </SafeAreaView>
    );
  }

  function encerrar() {
    setFim(Date.now());
    setPhase('fim');
  }

  function iniciarSerie() {
    setSerieInicio(Date.now());
    setPhase('serie');
  }

  function concluirSerie() {
    setSerieFim(Date.now());
    setPhase('confirmar');
  }

  function confirmar() {
    if (!passo || !routine) return;
    const novo: SessionSet = {
      exerciseId: passo.ex.exerciseId,
      nome: passo.ex.nome,
      grupo: passo.ex.grupo,
      tipo: passo.tipo,
      cargaKg: carga,
      ...(passo.ex.cargaPorLado ? { porLado: true } : {}),
      reps,
      inicio: serieInicio,
      fim: serieFim,
      descansoSeg: passo.descansoSeg,
      metaKg: passo.meta.cargaKg,
      metaReps: passo.meta.reps,
    };
    const proximas = { ...feitas, [i]: novo };
    setFeitas(proximas);
    const proximo = proximaSerie(passos, proximas, passo.exIndex);
    savePending({ routineId: routine.id, inicio, passo: proximo ?? i, feitas: proximas });
    if (proximo === undefined) {
      encerrar();
      return;
    }
    if (passos[proximo].exIndex !== passo.exIndex) {
      setConcluido(passo.exIndex);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    }
    setI(proximo);
    avisou.current = false;
    avisouFim.current = false;
    setDescansoTotal(passo.descansoSeg);
    setDescansoFim(Date.now() + passo.descansoSeg * 1000);
    setPhase('descanso');
  }

  function salvar(mesmoCurto = false) {
    if (!user || !routine || sets.length === 0) return;
    // Treino de poucos minutos costuma ser teste: pergunta antes de salvar.
    if (!mesmoCurto && (fim || Date.now()) - inicio < TREINO_CURTO_MS) {
      // Na web o aviso só tem OK (salva) e Cancelar (volta ao resumo, onde fica o Descartar).
      Alert.alert('Salvar um treino de menos de 2 minutos?', 'Se foi só um teste, toque em Descartar para ele não entrar no seu histórico.', [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Descartar',
          style: 'destructive',
          onPress: async () => {
            await clearPending();
            router.back();
          },
        },
        { text: 'Salvar mesmo assim', onPress: () => salvar(true) },
      ]);
      return;
    }
    setSalvando(true);
    const { id: sessionId, gravado } = saveSession(user.uid, {
      routineId: routine.id,
      routineNome: routine.nome,
      inicio,
      fim: fim || Date.now(),
      origem: 'celular',
      sets,
    });
    // O treino só sai do aparelho quando o servidor confirmar.
    gravado.then(clearPending).catch(() => {
      Alert.alert('Não deu pra salvar', 'O treino continua guardado no celular. Abra o mesmo treino de novo com internet para salvar.');
    });
    router.replace(`/treinos/sessao/${sessionId}`);
  }

  if (phase === 'fim') {
    return (
      <Resumo
        routineNome={routine.nome}
        sets={sets}
        inicio={inicio}
        fim={fim || Date.now()}
        anteriores={anteriores}
        onSalvar={() => salvar()}
        salvando={salvando}
        faltaram={pendentes(passos, feitas).filter((g) => g.faltam.length === g.total).map((g) => g.ex.nome)}
      />
    );
  }

  if (!passo) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: c.stage, padding: space.xl, gap: space.lg }}>
        <ScreenStatusBar dark />
        <T tone="stage">Este treino não tem exercícios.</T>
        <Button variant="stage" title="Voltar" onPress={() => router.back()} />
      </SafeAreaView>
    );
  }

  const doExercicio = passos.map((p, j) => ({ p, j })).filter(({ p }) => p.exIndex === passo.exIndex);
  if (concluido !== null) {
    const doEx = passos.map((p, j) => ({ p, j })).filter(({ p }) => p.exIndex === concluido);
    const exConcluido = doEx[0]?.p.ex;
    const antesDele = exConcluido ? melhor(anteriores.find((x) => x.sets.some((z) => z.exerciseId === exConcluido.exerciseId))?.sets.filter((z) => z.exerciseId === exConcluido.exerciseId) ?? []) : undefined;
    return (
      <ExercicioConcluido
        nome={exConcluido?.nome ?? ''}
        feitasDoEx={doEx.map(({ j }) => feitas[j]).filter(Boolean)}
        antes={antesDele}
        passos={passos}
        feitas={feitas}
        sugerido={i}
        descansoSeg={phase === 'descanso' ? Math.max(0, Math.ceil((descansoFim - now) / 1000)) : 0}
        onEscolher={(j) => {
          setConcluido(null);
          setI(j);
          savePending({ routineId: routine.id, inicio, passo: j, feitas });
        }}
        onEncerrar={() => {
          setConcluido(null);
          encerrar();
        }}
      />
    );
  }

  const grupos = pendentes(passos, feitas);
  const exerciciosFeitos = grupos.filter((g) => g.faltam.length === 0 && g.exIndex !== passo.exIndex).length;
  const outrosPendentes = grupos.filter((g) => g.faltam.length && g.exIndex !== passo.exIndex).length;
  // Esta é a última série que falta no treino todo: confirmar finaliza.
  const ultimaQueFalta = grupos.every((g) => g.faltam.every((j) => j === i));
  // Próximo exercício (o primeiro que ainda tem série, depois deste na ordem).
  const proxEx = grupos.filter((g) => g.faltam.length && g.exIndex !== passo.exIndex).sort((a, b) => (a.exIndex > passo.exIndex ? 0 : 1) - (b.exIndex > passo.exIndex ? 0 : 1) || a.exIndex - b.exIndex)[0];
  const porLado = passo.ex.cargaPorLado;
  const curto = (kg: number) => `${formatKg(kg)}${porLado ? '/lado' : ''}`;
  const validasAntes = passo.ex.seriesPrep;
  const linhas = doExercicio.map(({ p, j }) => {
    const feita = feitas[j];
    const agora = j === i;
    return {
      j,
      // A = aquecimento (A1, A2 quando há mais de um); válidas numeradas.
      rotulo: p.tipo === 'prep' ? (validasAntes > 1 ? `A${p.setIndex + 1}` : 'A') : String(p.setIndex - validasAntes + 1),
      kg: agora ? curto(carga) : feita ? curto(feita.cargaKg) : curto(p.meta.cargaKg),
      reps: String(agora ? reps : feita ? feita.reps : p.meta.reps),
      estado: agora ? ('agora' as const) : feita ? (p.tipo === 'prep' ? ('aquec' as const) : ('feita' as const)) : ('futura' as const),
    };
  });
  const emDescanso = phase === 'descanso';
  const descansoCumprido = emDescanso && now >= descansoFim;
  const tempoTopo = phase === 'confirmar' ? 220 : 300;

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <ScreenStatusBar dark />
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: space.lg }}>
        <FotoFundo uri={fotoDoExercicio(passo.ex.exerciseId)} altura={insets.top + tempoTopo}>
          <Row style={{ position: 'absolute', left: space.lg + 4, right: space.lg + 4, top: insets.top + space.sm, justifyContent: 'space-between' }}>
            <BotaoRedondo
              icone="close"
              rotulo="Encerrar treino"
              cor={c.bad}
              onPress={() =>
                Alert.alert('Encerrar treino?', 'Você vai para o resumo e pode salvar ou descartar as séries feitas até agora.', [
                  { text: 'Continuar treinando', style: 'cancel' },
                  { text: 'Encerrar', onPress: encerrar },
                ])
              }
            />
            <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center', height: 34, paddingHorizontal: 14, borderRadius: radius.pill, backgroundColor: 'rgba(7,9,15,0.55)' }}>
              <T variant="small" style={{ color: '#C9D0E0' }}>{routine.nome}</T>
              <T variant="small" style={{ color: c.accentText, fontWeight: '700' }}>{formatDuration((now - inicio) / 1000)}</T>
            </View>
            {outrosPendentes > 0 && phase !== 'serie' ? (
              <BotaoRedondo icone="swap-horizontal" rotulo="Trocar exercício" onPress={() => setEscolher(true)} />
            ) : (
              <View style={{ width: 44 }} />
            )}
          </Row>
          <View style={{ position: 'absolute', left: space.lg + 4, right: space.lg + 4, bottom: space.md, gap: space.sm }}>
            <T variant="title" style={{ fontSize: 28, lineHeight: 34 }} numberOfLines={2}>{passo.ex.nome}</T>
            <Row style={{ gap: space.sm, flexWrap: 'wrap' }}>
              <Etiqueta texto={passo.tipo === 'valida' ? `Série válida ${passo.setIndex - validasAntes + 1} de ${passo.ex.seriesValidas}` : 'Aquecimento'} azul={passo.tipo === 'valida'} />
              <Etiqueta texto={MUSCLE_LABEL[passo.ex.grupo]} />
              <Etiqueta texto={`Exercício ${exerciciosFeitos + 1} de ${grupos.length}`} />
            </Row>
          </View>
        </FotoFundo>

        <View style={{ paddingHorizontal: space.lg + 4, paddingTop: space.md, gap: space.md }}>
          {phase === 'confirmar' ? (
            <View style={{ gap: space.md }}>
              <View style={{ alignItems: 'center', gap: 2 }}>
                <T variant="big">Como foi a série?</T>
                <T muted center>
                  {feitas[i]
                    ? 'Mude se quiser corrigir.'
                    : difereDaMeta
                      ? `Veio igual à última vez. Meta desta série: ${formatCarga(passo.meta.cargaKg, porLado)} × ${passo.meta.reps}.`
                      : 'Já veio com a meta. Mude só se foi diferente.'}
                </T>
              </View>
              {temDesenho(passo.ex.exerciseId) ? <CargaVisual exerciseId={passo.ex.exerciseId} cargaKg={carga} porLado={porLado} /> : null}
              <Stepper dark size="lg" value={formatKg(carga)} label={porLado ? 'carga de cada lado' : 'carga'} onMinus={() => setCarga(Math.max(0, +(carga - passoCarga(passo.ex.exerciseId)).toFixed(2)))} onPlus={() => setCarga(+(carga + passoCarga(passo.ex.exerciseId)).toFixed(2))} />
              <Stepper dark size="lg" value={String(reps)} label="repetições" onMinus={() => setReps(Math.max(0, reps - 1))} onPlus={() => setReps(reps + 1)} />
              <T muted center>{`Tempo da série: ${formatDuration((serieFim - serieInicio) / 1000)}`}</T>
            </View>
          ) : (
            <>
              <Row style={{ gap: space.sm, paddingHorizontal: 2 }}>
                <T variant="small" faint style={{ width: 32, textAlign: 'center' }}>Nº</T>
                <T variant="small" faint style={{ flex: 1, textAlign: 'center' }}>Carga</T>
                <T variant="small" faint style={{ flex: 1, textAlign: 'center' }}>Reps</T>
                <View style={{ width: 44 }} />
              </Row>
              {linhas.map((l) => (
                <LinhaSerie
                  key={l.j}
                  {...l}
                  onPress={l.estado === 'feita' || l.estado === 'aquec' ? (phase === 'serie' ? undefined : () => { setI(l.j); setPhase('pronto'); }) : undefined}
                />
              ))}
              {phase === 'serie' ? (
                <BarraTempo cor={c.text} titulo="Em série" tempo={formatDuration((now - serieInicio) / 1000)} frac={((now - serieInicio) / 1000 % 60) / 60} />
              ) : emDescanso ? (
                <BarraTempo
                  cor={descansoCumprido ? c.good : c.warn}
                  titulo={descansoCumprido ? 'Pode ir' : 'Descanso'}
                  tempo={descansoCumprido ? `+${formatDuration((now - descansoFim) / 1000)}` : formatDuration((descansoFim - now) / 1000)}
                  frac={descansoCumprido ? 1 : descansoTotal ? (descansoFim - now) / (descansoTotal * 1000) : 0}
                  onMenos={descansoCumprido ? undefined : () => {
                    setDescansoFim(Math.max(Date.now(), descansoFim - 15000));
                    setDescansoTotal(Math.max(0, descansoTotal - 15));
                  }}
                  onMais={() => {
                    setDescansoFim(Math.max(Date.now(), descansoFim) + 15000);
                    setDescansoTotal(descansoTotal + 15);
                  }}
                />
              ) : temDesenho(passo.ex.exerciseId) ? (
                <CargaVisual exerciseId={passo.ex.exerciseId} cargaKg={carga} porLado={porLado} />
              ) : null}
              {phase === 'pronto' && difereDaMeta && antesAgora ? (
                <T muted variant="small" center>{`Veio igual à última vez. Meta: ${formatCarga(passo.meta.cargaKg, porLado)} × ${passo.meta.reps}.`}</T>
              ) : null}
              {passo.ex.nota && phase === 'pronto' ? <T muted center>{passo.ex.nota}</T> : null}
            </>
          )}
        </View>
      </ScrollView>

      <View style={{ paddingHorizontal: space.lg + 4, paddingTop: space.sm, paddingBottom: Math.max(insets.bottom, space.md), gap: space.sm, borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.06)', backgroundColor: c.bg }}>
        {phase === 'pronto' || phase === 'descanso' ? (
          <Button title={`Começar série ${linhas.find((l) => l.estado === 'agora')?.rotulo.startsWith('A') ? 'de aquecimento' : linhas.find((l) => l.estado === 'agora')?.rotulo ?? ''}`.trim()} onPress={iniciarSerie} />
        ) : phase === 'serie' ? (
          <Button variant="light" title="Concluir série" onPress={concluirSerie} style={{ backgroundColor: '#F2F4FA' }} />
        ) : (
          <>
            <Button title={ultimaQueFalta ? 'Confirmar e finalizar treino' : `Confirmar e descansar ${formatDuration(passo.descansoSeg)}`} onPress={confirmar} />
            <Button variant="ghost" title="Voltar à série" onPress={() => setPhase('serie')} small />
          </>
        )}
        {phase !== 'confirmar' ? (
          proxEx ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Próximo exercício: ${proxEx.ex.nome}. Toque para escolher outro.`}
              onPress={() => setEscolher(true)}
              disabled={phase === 'serie'}
              style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: space.md, opacity: pressed ? 0.7 : 1 })}
            >
              <Miniatura uri={fotoDoExercicio(proxEx.ex.exerciseId)} tamanho={44} />
              <View style={{ flex: 1 }}>
                <T variant="small" muted>{`Próximo · ${proxEx.faltam.length} ${proxEx.faltam.length === 1 ? 'série' : 'séries'}`}</T>
                <T style={{ fontWeight: '500' }} numberOfLines={1}>{proxEx.ex.nome}</T>
              </View>
              <Ionicons name="chevron-forward" size={20} color={c.textMuted} />
            </Pressable>
          ) : (
            <T variant="small" muted center>{ultimaQueFalta ? 'Última série do treino' : 'Último exercício do treino'}</T>
          )
        ) : null}
      </View>
      <EscolherExercicio
        visible={escolher}
        passos={passos}
        feitas={feitas}
        atual={passo.exIndex}
        onClose={() => setEscolher(false)}
        onEscolher={(j) => {
          setEscolher(false);
          setI(j);
          // Trocar no descanso mantém o cronômetro; fora dele, fica pronto pra começar.
          if (phase !== 'descanso') setPhase('pronto');
          if (routine) savePending({ routineId: routine.id, inicio, passo: j, feitas });
        }}
      />
    </View>
  );
}
