import { useEffect, useMemo, useState } from 'react';
import { Alert, Pressable, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { Fontes } from '@/components/Fontes';
import { BackHeader, Button, Card, Divider, Input, Row, Screen, Segmented, Stage, T } from '@/components/ui';
import { suggestMeals } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { saveDietPlan, useDietPlan } from '@/lib/db';
import { ACTIVITY_LABEL, ageFrom, computeDiet, MIN_DIET_AGE } from '@/lib/diet';
import type { ActivityLevel, DietGoal, DietPlan, Sex } from '@/lib/types';
import { c, space } from '@/theme/tokens';

// Dieta (docs/telas/14-Dieta.png e 15-DietaPlano.png). Calorias e macros
// saem só de fórmula (lib/diet.ts). A IA só escolhe os alimentos do
// cardápio, e o backend calcula as calorias deles pela tabela TACO.

const num = (s: string) => Number(s.replace(',', '.'));
const fmt = (n: number) => n.toLocaleString('pt-BR');
const COR = { proteina: c.accent, carbo: '#8FA6FF', gordura: '#F5B54A' };

function Donut({ plan }: { plan: DietPlan }) {
  const size = 128;
  const stroke = 18;
  const r = (size - stroke) / 2;
  const len = 2 * Math.PI * r;
  const kcal = { proteina: plan.proteinaG * 4, carbo: plan.carboG * 4, gordura: plan.gorduraG * 9 };
  const total = kcal.proteina + kcal.carbo + kcal.gordura || 1;
  let offset = 0;
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={{ position: 'absolute' }}>
        {(Object.keys(kcal) as (keyof typeof kcal)[]).map((k) => {
          const parte = (kcal[k] / total) * len;
          const el = (
            <Circle
              key={k}
              cx={size / 2}
              cy={size / 2}
              r={r}
              stroke={COR[k]}
              strokeWidth={stroke}
              fill="none"
              strokeDasharray={`${Math.max(0, parte - 3)} ${len}`}
              strokeDashoffset={-offset}
              transform={`rotate(-90 ${size / 2} ${size / 2})`}
            />
          );
          offset += parte;
          return el;
        })}
      </Svg>
      <T variant="big" tone="stage" style={{ fontSize: 26 }}>{fmt(plan.caloriasMeta)}</T>
      <T tone="stageMuted">kcal por dia</T>
    </View>
  );
}

function frase(p: DietPlan) {
  const dif = Math.abs(p.gastoTotalKcal - p.caloriasMeta);
  const prazo = p.semanasEstimadas ? ` chega em ${String(p.pesoMetaKg).replace('.', ',')} kg em umas ${p.semanasEstimadas} semanas` : '';
  if (p.objetivo === 'perder') return { base: `Você gasta cerca de ${fmt(p.gastoTotalKcal)} kcal. Comendo ${fmt(dif)} a menos,`, prazo: prazo || ' perde peso aos poucos' };
  if (p.objetivo === 'ganhar') return { base: `Você gasta cerca de ${fmt(p.gastoTotalKcal)} kcal. Comendo ${fmt(dif)} a mais,`, prazo: prazo || ' ganha peso aos poucos' };
  return { base: `Você gasta cerca de ${fmt(p.gastoTotalKcal)} kcal. Comendo isso,`, prazo: ' mantém o peso' };
}

function Plano({ plan, onRefazer, onGerar, gerando, erro }: { plan: DietPlan; onRefazer: () => void; onGerar: () => void; gerando: boolean; erro: string }) {
  const f = frase(plan);
  return (
    <Screen>
      <BackHeader title="Sua dieta" />
      <Stage style={{ padding: space.xl, gap: space.lg }}>
        <Row style={{ gap: space.lg }}>
          <Donut plan={plan} />
          <View style={{ flex: 1, gap: space.md }}>
            {[
              { k: 'proteina' as const, label: 'Proteína', g: plan.proteinaG },
              { k: 'carbo' as const, label: 'Carbo', g: plan.carboG },
              { k: 'gordura' as const, label: 'Gordura', g: plan.gorduraG },
            ].map((m) => (
              <Row key={m.k} style={{ justifyContent: 'space-between', gap: space.sm }}>
                <Row style={{ gap: space.sm, flex: 1 }}>
                  <View style={{ width: 14, height: 14, borderRadius: 4, backgroundColor: COR[m.k] }} />
                  <T tone="stageMuted" numberOfLines={1} style={{ flexShrink: 1 }}>{m.label}</T>
                </Row>
                <T variant="heading" tone="stage">{`${m.g} g`}</T>
              </Row>
            ))}
          </View>
        </Row>
        <Divider dark />
        <T tone="stageMuted" style={{ fontSize: 16, lineHeight: 22 }}>
          {f.base}
          <T variant="heading" tone="stage" style={{ fontSize: 16 }}>{f.prazo}</T>.
        </T>
      </Stage>

      <Card style={{ gap: 0 }}>
        <Row style={{ justifyContent: 'space-between', marginBottom: space.sm }}>
          <T variant="heading" style={{ fontSize: 20 }}>Um dia de exemplo</T>
          <Pressable accessibilityRole="button" onPress={onGerar} disabled={gerando}>
            <T variant="heading" accent style={{ opacity: gerando ? 0.4 : 1 }}>{plan.cardapio ? 'Gerar outro' : 'Gerar'}</T>
          </Pressable>
        </Row>
        {gerando ? <T muted style={{ paddingVertical: space.md }}>Montando um dia de exemplo com a tabela TACO…</T> : null}
        {!gerando && !plan.cardapio ? <T muted style={{ paddingVertical: space.md }}>Toque em Gerar para ver um dia de refeições dentro da sua meta.</T> : null}
        {!gerando && plan.cardapio
          ? plan.cardapio.refeicoes.map((r) => (
              <View key={r.nome}>
                <Divider />
                <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start', paddingVertical: space.md }}>
                  <View style={{ flex: 1, gap: 2 }}>
                    <T variant="heading">{r.nome}</T>
                    <T muted>{r.itens.map((i) => `${i.gramas} g de ${i.nome.toLowerCase()}`).join(' · ')}</T>
                  </View>
                  <T variant="heading" muted>{`${fmt(r.kcal)} kcal`}</T>
                </Row>
              </View>
            ))
          : null}
        {plan.cardapio && !gerando ? (
          <T variant="small" faint style={{ marginTop: space.sm }}>
            {`Total ${fmt(plan.cardapio.totais.kcal)} kcal. Calorias de cada alimento pela tabela TACO; a IA só escolheu os alimentos.`}
          </T>
        ) : null}
        {erro ? <T variant="small" tone="bad" style={{ marginTop: space.sm }}>{erro}</T> : null}
      </Card>

      <Fontes ids={plan.fontes} titulo="De onde vêm estes números" />
      <T variant="small" muted>
        Estimativa por fórmula, com erro individual que pode passar de 10%. Pese-se algumas vezes por semana e ajuste pela média. Não substitui acompanhamento com nutricionista.
      </T>
      <Button variant="secondary" title="Refazer minha meta" onPress={onRefazer} />
    </Screen>
  );
}

export default function Dieta() {
  const { user, profile } = useAuth();
  const atual = useDietPlan(user?.uid);
  const [editando, setEditando] = useState(false);

  const [sexo, setSexo] = useState<Sex | undefined>(profile?.sexo);
  const [idade, setIdade] = useState(profile ? String(ageFrom(profile.nascimento)) : '');
  const [altura, setAltura] = useState(profile ? String(profile.alturaCm) : '');
  const [peso, setPeso] = useState(profile ? String(profile.pesoKg).replace('.', ',') : '');
  const [meta, setMeta] = useState('');
  const [objetivo, setObjetivo] = useState<DietGoal>();
  const [atividade, setAtividade] = useState<ActivityLevel>('leve');
  const [refeicoes, setRefeicoes] = useState('4');
  const [restricoes, setRestricoes] = useState('');
  const [gerando, setGerando] = useState(false);
  const [erro, setErro] = useState('');

  useEffect(() => {
    if (!atual) return;
    setSexo(atual.sexo);
    setIdade(String(atual.idade));
    setAltura(String(atual.alturaCm));
    setPeso(String(atual.pesoKg).replace('.', ','));
    setMeta(String(atual.pesoMetaKg).replace('.', ','));
    setObjetivo(atual.objetivo);
    setAtividade(atual.atividade);
    setRefeicoes(String(atual.refeicoesPorDia));
    setRestricoes(atual.restricoes);
  }, [atual]);

  const idadeOk = num(idade) >= MIN_DIET_AGE && num(idade) <= 100;
  const alturaOk = num(altura) >= 120 && num(altura) <= 230;
  const pesoOk = num(peso) >= 30 && num(peso) <= 300;
  const metaOk = num(meta) >= 30 && num(meta) <= 300;
  // A meta de peso precisa ir na direção do objetivo.
  const direcaoOk =
    !objetivo || !pesoOk || !metaOk || objetivo === 'manter' || (objetivo === 'perder' ? num(meta) < num(peso) : num(meta) > num(peso));
  const pronto = !!sexo && !!objetivo && idadeOk && alturaOk && pesoOk && (objetivo === 'manter' || metaOk) && direcaoOk;

  const previa = useMemo(
    () =>
      pronto
        ? computeDiet({
            sexo: sexo!,
            idade: num(idade),
            alturaCm: num(altura),
            pesoKg: num(peso),
            pesoMetaKg: objetivo === 'manter' && !metaOk ? num(peso) : num(meta),
            objetivo: objetivo!,
            atividade,
            refeicoesPorDia: num(refeicoes),
            restricoes: restricoes.trim().slice(0, 200),
          })
        : null,
    [pronto, sexo, idade, altura, peso, meta, metaOk, objetivo, atividade, refeicoes, restricoes],
  );

  async function gerarCardapio(plan: DietPlan) {
    if (!user) return;
    setErro('');
    setGerando(true);
    try {
      const { cardapio } = await suggestMeals(plan);
      await saveDietPlan(user.uid, { ...plan, cardapio });
    } catch (e) {
      setErro(`Não deu pra montar o cardápio agora: ${String((e as Error).message ?? e)}`);
    } finally {
      setGerando(false);
    }
  }

  function calcular() {
    if (!user || !previa) return;
    const plan: DietPlan = { ...previa, atualizadoEm: Date.now() };
    saveDietPlan(user.uid, plan).catch((e) => Alert.alert('Não deu pra salvar', String((e as Error).message ?? e)));
    setEditando(false);
    gerarCardapio(plan);
  }

  if (atual && !editando) {
    return <Plano plan={atual} onRefazer={() => setEditando(true)} onGerar={() => gerarCardapio(atual)} gerando={gerando} erro={erro} />;
  }

  return (
    <Screen footer={<Button title="Calcular minha meta" onPress={calcular} disabled={!pronto} />}>
      <BackHeader title="Dieta" />
      <View style={{ gap: space.xs }}>
        <T variant="title" style={{ fontSize: 34 }}>Monte sua meta</T>
        <T muted>Calorias e macros saem de fórmula. A IA só monta as refeições.</T>
      </View>

      <Segmented label="Sexo" value={sexo} onChange={setSexo} options={[{ value: 'masculino', label: 'Masculino' }, { value: 'feminino', label: 'Feminino' }]} />
      <Row style={{ alignItems: 'flex-start' }}>
        <View style={{ flex: 1 }}><Input label="Idade" value={idade} onChangeText={setIdade} keyboardType="number-pad" /></View>
        <View style={{ flex: 1 }}><Input label="Altura (cm)" value={altura} onChangeText={setAltura} keyboardType="decimal-pad" /></View>
      </Row>
      <Row style={{ alignItems: 'flex-start' }}>
        <View style={{ flex: 1 }}><Input label="Peso atual (kg)" value={peso} onChangeText={setPeso} keyboardType="decimal-pad" /></View>
        <View style={{ flex: 1 }}><Input label="Peso meta (kg)" value={meta} onChangeText={setMeta} keyboardType="decimal-pad" /></View>
      </Row>
      {idade && !idadeOk ? (
        <T variant="small" tone="bad">{`As fórmulas foram validadas em adultos. Abaixo de ${MIN_DIET_AGE} anos, procure um nutricionista.`}</T>
      ) : null}
      {!direcaoOk ? <T variant="small" tone="bad">{objetivo === 'perder' ? 'Para perder gordura, o peso meta precisa ser menor que o atual.' : 'Para ganhar massa, o peso meta precisa ser maior que o atual.'}</T> : null}

      <Segmented label="Objetivo" value={objetivo} onChange={setObjetivo} options={[{ value: 'perder', label: 'Perder gordura' }, { value: 'manter', label: 'Manter' }, { value: 'ganhar', label: 'Ganhar massa' }]} />
      <Segmented
        label="Atividade fora da academia"
        value={atividade}
        onChange={setAtividade}
        options={(Object.keys(ACTIVITY_LABEL) as ActivityLevel[]).map((k) => ({ value: k, label: ACTIVITY_LABEL[k].split(':')[0] }))}
      />
      <T variant="small" muted style={{ marginTop: -space.sm }}>{ACTIVITY_LABEL[atividade].split(': ')[1]}</T>
      <Segmented label="Refeições por dia" value={refeicoes} onChange={setRefeicoes} options={['3', '4', '5', '6'].map((v) => ({ value: v, label: v }))} />
      <Input label="Restrições e alimentos que não come" value={restricoes} onChangeText={setRestricoes} placeholder="Ex.: sem lactose, não gosto de peixe" maxLength={200} />

      {previa ? (
        <Card highlight style={{ gap: space.xs }}>
          <T variant="field" accent>Prévia</T>
          <T variant="big">{`${fmt(previa.caloriasMeta)} kcal · ${previa.proteinaG} g de proteína`}</T>
          <T muted variant="small">{`Gasto estimado ${fmt(previa.gastoTotalKcal)} kcal/dia (basal ${fmt(previa.basalKcal)}).`}</T>
        </Card>
      ) : null}
    </Screen>
  );
}
