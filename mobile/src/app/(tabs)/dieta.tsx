import { garantirAutorizacaoIA } from '@/lib/consentimentoIA';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { Alert } from '@/lib/alert';
import Svg, { Circle } from 'react-native-svg';

import { FoodPicker } from '@/components/FoodPicker';
import { Button, Card, Divider, Header, Input, Row, Screen, Segmented, Stage, T } from '@/components/ui';
import { suggestMeals } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { deleteDietPlan, saveAgua, saveDietPlan, saveFoodLog, useAgua, useBodyMetrics, useDietPlan, useFoodLog, useFoodLogs, useSessions } from '@/lib/db';
import {
  ACTIVITY_LABEL,
  ageFrom,
  computeDiet,
  mealNames,
  MIN_DIET_AGE,
  MIN_TREND_DAYS,
  MIN_WEIGH_INS,
  EXTRA,
  itensComidos,
  padroesDoPlano,
  paraSalvar,
  PROTEIN_PER_MEAL_G_PER_KG,
  waterGoal,
  weeklyAdjustment,
} from '@/lib/diet';
import { acharAlimento } from '@/lib/alimentos';
import { useOnline } from '@/lib/rede';
import { adicionar, comoPadrao, extras, igualAoPadrao, marcadas, marcar, refeicoesDoDia, remover, trocarRefeicao } from '@/lib/refeicoes';
import { diaId, itemFrom, mediaConsumo, sumMacros, swapOptions } from '@/lib/foods';
import type { ActivityLevel, CardapioItem, DietGoal, DietPlan, FoodLogItem, Sex } from '@/lib/types';
import { c, radius, space, theme } from '@/theme/tokens';

// Dieta. Três partes:
//  - Hoje: diário do dia com a TACO inteira, quanto falta de calorias e
//    macros, e a proteína de cada refeição (schoenfeld2018-refeicao).
//  - Plano: metas por fórmula e o ajuste semanal pela evolução real do peso
//    (weeklyAdjustment em lib/diet.ts).
//  - Cardápio: um dia de exemplo montado pela IA, com gramas ajustadas pelo
//    backend para bater calorias e proteína, e troca por alimento equivalente.
// A IA nunca decide as metas; as calorias dos alimentos vêm sempre da TACO.

const num = (s: string) => Number(s.replace(',', '.'));
const fmt = (n: number) => Math.round(n).toLocaleString('pt-BR');
const kg = (n: number) => n.toFixed(1).replace('.', ',').replace(',0', '');
const COR = { proteina: c.accent, carbo: '#8FA6FF', gordura: '#F5B54A' };
const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

// ---------- peças ----------

/** "2 unidades (100 g)", "1 lata de 350 ml" ou "300 ml" para bebida. */
function quantidade(it: FoodLogItem) {
  const u = acharAlimento(it.tacoId)?.liquido ? 'ml' : 'g';
  if (!it.porcao) return `${it.gramas} ${u}`;
  return /\bml\b|litro/.test(it.porcao) ? it.porcao : `${it.porcao} (${it.gramas} ${u})`;
}

function Barra({ label, valor, meta, cor }: { label: string; valor: number; meta: number; cor: string }) {
  const pct = meta > 0 ? Math.min(1, valor / meta) : 0;
  return (
    <View style={{ flex: 1, gap: 6 }}>
      <T variant="small" tone="stageMuted">{label}</T>
      <View style={{ height: 8, borderRadius: 4, backgroundColor: '#26304A', overflow: 'hidden' }}>
        <View style={{ width: `${pct * 100}%`, height: 8, borderRadius: 4, backgroundColor: cor }} />
      </View>
      <T variant="small" tone="stage" style={{ fontWeight: '700' }}>{`${fmt(valor)} / ${fmt(meta)} g`}</T>
    </View>
  );
}

function Anel({ pct, children }: { pct: number; children: ReactNode }) {
  const size = 132;
  const stroke = 14;
  const r = (size - stroke) / 2;
  const len = 2 * Math.PI * r;
  const passou = pct > 1.05;
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={{ position: 'absolute' }}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke="#26304A" strokeWidth={stroke} fill="none" />
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={passou ? '#F5B54A' : c.accent}
          strokeWidth={stroke}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={`${len * Math.min(1, pct)} ${len}`}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </Svg>
      {children}
    </View>
  );
}

// ---------- Água ----------

/** Recipientes comuns (volume da embalagem ou do copo). */
const RECIPIENTES = [
  { ml: 200, nome: 'Copo', icone: 'cafe-outline' as const },
  { ml: 300, nome: 'Copo grande', icone: 'cafe-outline' as const },
  { ml: 500, nome: 'Garrafinha', icone: 'water-outline' as const },
  { ml: 1000, nome: 'Garrafa 1 L', icone: 'water-outline' as const },
  { ml: 1500, nome: 'Garrafa 1,5 L', icone: 'water-outline' as const },
];
const AZUL_AGUA = '#2BA3E0';
const litros = (ml: number) => `${(ml / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 2 })} L`;
const mlOuL = (ml: number) => (ml >= 1000 ? litros(ml) : `${ml} ml`);

/**
 * Água do dia: botões de copo e garrafa, "outro" para digitar, desfazer o
 * último. Meta calculada por waterGoal (efsa2010-agua, acsm2007-hidratacao)
 * pelo sexo, nível de atividade, peso e treino do dia; ou a escolhida.
 */
function Agua({ uid, dia, plan }: { uid: string; dia: string; plan: DietPlan }) {
  const agua = useAgua(uid, dia);
  const { items: sessoes } = useSessions(uid, 20);
  const treinou = sessoes.some((x) => diaId(new Date(x.inicio)) === dia);
  const total = agua.reduce((a, n) => a + n, 0);
  const conta = waterGoal(plan, treinou);
  const meta = conta.ml;
  const porque = [
    conta.escolhida ? `${mlOuL(conta.base)} que você escolheu` : `${mlOuL(conta.base - conta.atividade)} de referência`,
    conta.atividade ? `${mlOuL(conta.atividade)} pelo seu nível de atividade` : '',
    conta.treino ? `${mlOuL(conta.treino)} pelo treino de hoje` : '',
  ].filter(Boolean);
  const [outro, setOutro] = useState(false);
  const [valor, setValor] = useState('');
  const [mudarMeta, setMudarMeta] = useState(false);
  const [novaMeta, setNovaMeta] = useState('');
  const pct = Math.min(1, total / meta);

  const gravar = (lista: number[]) => saveAgua(uid, dia, lista).catch((e) => Alert.alert('Não deu pra salvar', String((e as Error).message ?? e)));
  const somar = (ml: number) => {
    if (ml > 0 && ml <= 5000) gravar([...agua, Math.round(ml)]);
  };
  const salvarMeta = () => {
    const l = Number(novaMeta.replace(',', '.'));
    if (!(l >= 0.5 && l <= 8)) return Alert.alert('Meta inválida', 'Digite entre 0,5 e 8 litros.');
    saveDietPlan(uid, { ...plan, aguaMetaMl: Math.round(l * 1000), atualizadoEm: Date.now() }).catch(() => {});
    setMudarMeta(false);
  };

  return (
    <Card style={{ gap: space.md }}>
      <Row style={{ gap: space.md }}>
        <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: theme.dark ? 'rgba(43,163,224,0.18)' : '#E3F3FC', alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="water" size={22} color={AZUL_AGUA} />
        </View>
        <View style={{ flex: 1 }}>
          <T variant="heading" style={{ fontSize: 18 }}>Água</T>
          <T muted variant="small">{total >= meta ? 'Meta do dia batida' : `Faltam ${mlOuL(meta - total)}`}</T>
        </View>
        <Row style={{ alignItems: 'baseline', gap: 4 }}>
          <T variant="big" style={{ fontSize: 24 }}>{litros(total)}</T>
          <T muted>{`de ${litros(meta)}`}</T>
        </Row>
      </Row>

      <View style={{ height: 10, borderRadius: 5, backgroundColor: c.surfaceAlt, overflow: 'hidden' }}>
        <View style={{ width: `${pct * 100}%`, height: 10, borderRadius: 5, backgroundColor: AZUL_AGUA }} />
      </View>
      <T variant="small" muted>
        {`Sua meta: ${porque.join(' + ')}.${conta.treino || !plan.pesoKg ? '' : ` Em dia de treino sobe ${mlOuL(waterGoal(plan, true).treino)}.`}`}
      </T>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
        {RECIPIENTES.map((r) => (
          <Pressable
            key={r.ml}
            accessibilityRole="button"
            accessibilityLabel={`Adicionar ${r.nome}, ${mlOuL(r.ml)}`}
            onPress={() => somar(r.ml)}
            style={({ pressed }) => ({
              flexGrow: 1,
              flexBasis: '30%',
              minHeight: 56,
              borderRadius: radius.md,
              backgroundColor: c.surfaceAlt,
              alignItems: 'center',
              justifyContent: 'center',
              paddingVertical: space.xs,
              opacity: pressed ? 0.6 : 1,
            })}
          >
            <T variant="heading" style={{ fontSize: 15 }}>{`+${mlOuL(r.ml)}`}</T>
            <T variant="small" muted>{r.nome}</T>
          </Pressable>
        ))}
        <Pressable
          accessibilityRole="button"
          onPress={() => setOutro((v) => !v)}
          style={({ pressed }) => ({
            flexGrow: 1,
            flexBasis: '30%',
            minHeight: 56,
            borderRadius: radius.md,
            borderWidth: 1,
            borderStyle: 'dashed',
            borderColor: c.border,
            alignItems: 'center',
            justifyContent: 'center',
            opacity: pressed ? 0.6 : 1,
          })}
        >
          <T variant="heading" style={{ fontSize: 15 }} accent>Outro</T>
          <T variant="small" muted>digitar ml</T>
        </Pressable>
      </View>

      {outro ? (
        <Row style={{ gap: space.sm }}>
          <View style={{ flex: 1 }}>
            <Input value={valor} onChangeText={(t) => setValor(t.replace(/[^0-9]/g, '').slice(0, 4))} keyboardType="number-pad" placeholder="Quantos ml? Ex.: 750" />
          </View>
          <Button
            small
            title="Adicionar"
            disabled={!Number(valor)}
            onPress={() => {
              somar(Number(valor));
              setValor('');
              setOutro(false);
            }}
          />
        </Row>
      ) : null}

      <Row style={{ justifyContent: 'space-between' }}>
        {agua.length ? (
          <Pressable accessibilityRole="button" onPress={() => gravar(agua.slice(0, -1))} style={{ minHeight: 44, justifyContent: 'center' }}>
            <T variant="small" muted style={{ fontWeight: '600' }}>{`Desfazer o último (${mlOuL(agua[agua.length - 1])})`}</T>
          </Pressable>
        ) : (
          <View />
        )}
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            setNovaMeta((meta / 1000).toLocaleString('pt-BR'));
            setMudarMeta((v) => !v);
          }}
          style={{ minHeight: 44, justifyContent: 'center' }}
        >
          <T variant="small" accent style={{ fontWeight: '600' }}>Mudar a meta</T>
        </Pressable>
      </Row>

      {mudarMeta ? (
        <View style={{ gap: space.sm }}>
          <Row style={{ gap: space.sm }}>
            <View style={{ flex: 1 }}>
              <Input value={novaMeta} onChangeText={(t) => setNovaMeta(t.replace(/[^0-9,.]/g, '').slice(0, 4))} keyboardType="decimal-pad" placeholder="Litros por dia" />
            </View>
            <Button small title="Salvar" onPress={salvarMeta} />
          </Row>
          <T variant="small" muted>
            {`A conta do app dá ${litros(waterGoal({ ...plan, aguaMetaMl: undefined }).ml)} por dia (o resto da água vem da comida). Calor e treino longo pedem mais.`}
          </T>
          {plan.aguaMetaMl ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                const { aguaMetaMl: _, ...sem } = plan;
                saveDietPlan(uid, { ...sem, atualizadoEm: Date.now() }).catch(() => {});
                setMudarMeta(false);
              }}
              style={{ minHeight: 44, justifyContent: 'center' }}
            >
              <T variant="small" accent style={{ fontWeight: '600' }}>Voltar para a referência</T>
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </Card>
  );
}

// ---------- Hoje ----------

/** Um alimento de uma refeição ou dos extras, com o x de tirar (44 pt). */
function LinhaItem({ it, apagado, onRemover }: { it: FoodLogItem; apagado?: boolean; onRemover: () => void }) {
  return (
    <Row style={{ gap: space.sm, minHeight: 36 }}>
      <T style={{ flex: 1, color: apagado ? c.textMuted : c.text }} numberOfLines={1}>{it.nome}</T>
      <T muted variant="small">{`${quantidade(it)}, ${fmt(it.kcal)} kcal`}</T>
      <Pressable accessibilityRole="button" accessibilityLabel={`Tirar ${it.nome}`} onPress={onRemover} style={{ width: 36, height: 36, marginRight: -8, alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name="close" size={18} color={c.textFaint} />
      </Pressable>
    </Row>
  );
}

/** Círculo de marcar a refeição como comida (44 pt): vazio ou verde com check. */
function BotaoComi({ feita, onPress, desativado }: { feita: boolean; onPress: () => void; desativado?: boolean }) {
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: feita, disabled: desativado }}
      accessibilityLabel={feita ? 'Comi. Toque para desmarcar' : 'Marcar como comida'}
      disabled={desativado}
      onPress={onPress}
      style={({ pressed }) => ({
        width: 44,
        height: 44,
        borderRadius: 22,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: feita ? c.good : 'transparent',
        borderWidth: feita ? 0 : 2.5,
        borderColor: c.border,
        opacity: desativado ? 0.4 : pressed ? 0.7 : 1,
      })}
    >
      {feita ? <Ionicons name="checkmark" size={24} color="#fff" /> : null}
    </Pressable>
  );
}

function Hoje({ plan, uid }: { plan: DietPlan; uid: string }) {
  const [data, setData] = useState(new Date());
  const id = diaId(data);
  const dia = useFoodLog(uid, id);
  const [picker, setPicker] = useState<number | null>(null);
  const nomes = mealNames(plan.refeicoesPorDia);
  const padroes = padroesDoPlano(plan);
  const refeicoes = refeicoesDoDia(dia, padroes, plan.refeicoesPorDia);
  const doDiaExtra = extras(dia);
  const comidos = itensComidos({ itens: dia.itens, concluidas: marcadas(dia) });
  const total = sumMacros(comidos);
  const falta = plan.caloriasMeta - total.kcal;
  // O que ainda está planejado (refeições não marcadas): mostra onde o dia vai fechar.
  const planejado = sumMacros(refeicoes.filter((r) => !r.concluida).flatMap((r) => r.itens)).kcal;
  const hoje = id === diaId();
  const protMinRefeicao = Math.round(plan.pesoKg * PROTEIN_PER_MEAL_G_PER_KG);

  const gravar = (novo: { itens: FoodLogItem[]; concluidas: number[] }) =>
    saveFoodLog(uid, id, novo.itens, novo.concluidas).catch((e) => Alert.alert('Não deu pra salvar', String((e as Error).message ?? e)));
  const salvarPadrao = (ri: number, itens: FoodLogItem[]) => {
    const novos = Array.from({ length: plan.refeicoesPorDia }, (_, k) => padroes[k] ?? []);
    novos[ri] = comoPadrao(itens);
    saveDietPlan(uid, { ...plan, refeicoesPadrao: paraSalvar(novos), atualizadoEm: Date.now() }).catch((e) => Alert.alert('Não deu pra salvar', String((e as Error).message ?? e)));
  };
  const mudarDia = (d: number) => {
    const n = new Date(data);
    n.setDate(n.getDate() + d);
    if (n.getTime() <= Date.now()) setData(n);
  };

  return (
    <>
      <Row style={{ justifyContent: 'space-between' }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Dia anterior" onPress={() => mudarDia(-1)} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginLeft: -10 }}>
          <Ionicons name="chevron-back" size={24} color={c.textMuted} />
        </Pressable>
        <T variant="heading">{hoje ? 'Hoje' : `${data.getDate()} ${MESES[data.getMonth()]}`}</T>
        <Pressable accessibilityRole="button" accessibilityLabel="Próximo dia" onPress={() => mudarDia(1)} disabled={hoje} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginRight: -10 }}>
          <Ionicons name="chevron-forward" size={24} color={hoje ? c.border : c.textMuted} />
        </Pressable>
      </Row>

      <Stage style={{ padding: space.xl, gap: space.lg }}>
        <Row style={{ gap: space.xl }}>
          <Anel pct={total.kcal / plan.caloriasMeta}>
            <T variant="big" tone="stage" style={{ fontSize: 26 }}>{fmt(Math.abs(falta))}</T>
            <T variant="small" tone="stageMuted">{falta >= 0 ? 'kcal faltam' : 'kcal a mais'}</T>
          </Anel>
          <View style={{ flex: 1, gap: 4 }}>
            <T tone="stageMuted">{`Comeu ${fmt(total.kcal)} de ${fmt(plan.caloriasMeta)} kcal`}</T>
            <T variant="big" tone="stage" style={{ fontSize: 30 }}>{`${fmt(total.proteinaG)} g`}</T>
            <T variant="small" tone="stageMuted">{`de ${plan.proteinaG} g de proteína`}</T>
          </View>
        </Row>
        <Row style={{ gap: space.md, alignItems: 'flex-start' }}>
          <Barra label="Proteína" valor={total.proteinaG} meta={plan.proteinaG} cor={COR.proteina} />
          <Barra label="Carbo" valor={total.carboG} meta={plan.carboG} cor={COR.carbo} />
          <Barra label="Gordura" valor={total.gorduraG} meta={plan.gorduraG} cor={COR.gordura} />
        </Row>
        {planejado > 0 ? (
          <T variant="small" tone="stageMuted">
            {`Com o que falta das refeições (${fmt(planejado)} kcal), o dia fecha em ${fmt(total.kcal + planejado)} kcal.`}
          </T>
        ) : null}
      </Stage>

      <Agua uid={uid} dia={id} plan={plan} />

      {refeicoes.map((r) => {
        const nome = nomes[r.indice];
        const m = sumMacros(r.itens);
        const doCardapio = plan.cardapio?.refeicoes[r.indice];
        const bateu = m.proteinaG >= protMinRefeicao;
        const padrao = padroes[r.indice];
        const podeSalvarPadrao = !r.doPadrao && r.itens.length > 0 && !igualAoPadrao(r.itens, padrao);
        return (
          <Card key={nome} style={{ gap: space.sm, borderColor: r.concluida ? c.good : c.border, borderWidth: r.concluida ? 1.5 : 1 }}>
            <Row style={{ gap: space.md }}>
              <BotaoComi feita={r.concluida} desativado={!r.concluida && r.itens.length === 0} onPress={() => gravar(marcar(dia, padroes, r.indice, !r.concluida))} />
              <View style={{ flex: 1 }}>
                <T variant="heading" style={{ fontSize: 17 }}>{nome}</T>
                <T muted variant="small">
                  {r.itens.length === 0 ? 'Nada anotado' : r.concluida ? 'Comida' : r.doPadrao ? 'Seu padrão' : 'Ainda não comeu'}
                </T>
              </View>
              {r.itens.length ? (
                <Row style={{ alignItems: 'baseline', gap: 3 }}>
                  <T variant="heading" style={{ fontSize: 17, color: r.concluida ? c.text : c.textMuted }}>{fmt(m.kcal)}</T>
                  <T muted variant="small">kcal</T>
                </Row>
              ) : null}
            </Row>
            {r.itens.length ? (
              <Row style={{ gap: space.sm }}>
                <View style={{ flex: 1, height: 6, borderRadius: 3, backgroundColor: c.surfaceAlt, overflow: 'hidden' }}>
                  <View style={{ width: `${Math.min(1, m.proteinaG / plan.proteinaPorRefeicaoG) * 100}%`, height: 6, backgroundColor: bateu ? c.good : c.accent }} />
                </View>
                <T variant="small" style={{ color: bateu ? c.good : c.textMuted, fontWeight: '600' }}>{`${fmt(m.proteinaG)}/${plan.proteinaPorRefeicaoG} g proteína`}</T>
              </Row>
            ) : null}
            {r.itens.map((it, k) => (
              <LinhaItem key={`${it.tacoId}-${k}`} it={it} apagado={!r.concluida} onRemover={() => gravar(remover(dia, padroes, r.indice, k))} />
            ))}
            <Row style={{ gap: space.lg, flexWrap: 'wrap' }}>
              <Pressable accessibilityRole="button" onPress={() => setPicker(r.indice)} style={{ minHeight: 44, justifyContent: 'center' }}>
                <T variant="heading" accent>+ Alimento</T>
              </Pressable>
              {podeSalvarPadrao ? (
                <Pressable accessibilityRole="button" onPress={() => salvarPadrao(r.indice, r.itens)} style={{ minHeight: 44, justifyContent: 'center' }}>
                  <T variant="heading" muted>{padrao?.length ? 'Atualizar padrão' : 'Salvar como padrão'}</T>
                </Pressable>
              ) : null}
              {doCardapio && r.itens.length === 0 ? (
                <Pressable accessibilityRole="button" onPress={() => gravar(marcar(trocarRefeicao(dia, r.indice, doCardapio.itens), undefined, r.indice, true))} style={{ minHeight: 44, justifyContent: 'center' }}>
                  <T variant="heading" muted>Comi o do cardápio</T>
                </Pressable>
              ) : null}
            </Row>
          </Card>
        );
      })}

      {/* Comi a mais: fora das refeições, só deste dia */}
      <Card style={{ gap: space.sm }}>
        <Row style={{ justifyContent: 'space-between' }}>
          <View style={{ flex: 1 }}>
            <T variant="heading" style={{ fontSize: 18 }}>Comi a mais</T>
            <T muted variant="small">{doDiaExtra.length ? `${fmt(sumMacros(doDiaExtra).kcal)} kcal fora das refeições` : 'O que você comeu fora das refeições. Vale só para este dia.'}</T>
          </View>
          <Ionicons name="ice-cream-outline" size={22} color={c.textMuted} />
        </Row>
        {doDiaExtra.map((it, k) => (
          <LinhaItem key={`${it.tacoId}-${k}`} it={it} onRemover={() => gravar(remover(dia, padroes, EXTRA, k))} />
        ))}
        <Pressable accessibilityRole="button" onPress={() => setPicker(EXTRA)} style={{ minHeight: 44, justifyContent: 'center' }}>
          <T variant="heading" accent>+ Alimento</T>
        </Pressable>
      </Card>

      <T variant="small" muted>
        {`Só conta o que está marcado como comido e o que você comeu a mais. Proteína por refeição: meta de ${plan.proteinaPorRefeicaoG} g; fica verde a partir de ${protMinRefeicao}\u00a0g (0,4 g/kg), o indicado em cada uma de 4 ou mais refeições.`}
      </T>

      <FoodPicker
        visible={picker !== null}
        titulo={picker === EXTRA ? 'Comi a mais' : picker !== null ? nomes[picker] : ''}
        faltaKcal={falta}
        onClose={() => setPicker(null)}
        onAdd={(f, g, porcao) => {
          if (picker === null) return;
          gravar(adicionar(dia, padroes, picker, { ...itemFrom(f, g), ...(porcao ? { porcao } : {}), refeicao: picker }));
        }}
      />
    </>
  );
}

// ---------- Plano ----------

function Plano({ plan, uid, onRefazer }: { plan: DietPlan; uid: string; onRefazer: () => void }) {
  const { items: medidas } = useBodyMetrics(uid);
  const { items: diario } = useFoodLogs(uid, 15);
  const pesoAtual = medidas[0]?.pesoKg ?? plan.pesoKg;
  const consumo = useMemo(() => mediaConsumo(diario, plan.caloriasMeta), [diario, plan.caloriasMeta]);
  const ajuste = useMemo(
    () => weeklyAdjustment({ ...plan, pesoKg: pesoAtual }, medidas.map((m) => ({ data: m.data, pesoKg: m.pesoKg })), consumo),
    [plan, pesoAtual, medidas, consumo],
  );
  const kgSem = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n).toFixed(2).replace('.', ',')} kg/sem`;
  const protMin = Math.round(plan.pesoKg * PROTEIN_PER_MEAL_G_PER_KG);

  function aplicar() {
    if (ajuste.status !== 'ajustar') return;
    const novo = computeDiet({ ...plan, pesoKg: pesoAtual, ajusteKcal: (plan.ajusteKcal ?? 0) + ajuste.ajusteKcal });
    saveDietPlan(uid, {
      ...novo,
      cardapio: plan.cardapio,
      ajustes: [...(plan.ajustes ?? []), { data: Date.now(), kcal: ajuste.ajusteKcal, ritmoKgSemana: ajuste.ritmoKgSemana }],
      atualizadoEm: Date.now(),
    }).catch((e) => Alert.alert('Não deu pra salvar', String((e as Error).message ?? e)));
  }

  const diferenca = Math.round(plan.gastoTotalKcal - plan.caloriasMeta);
  const objetivo =
    plan.objetivo === 'manter'
      ? 'Para manter o seu peso'
      : `Para chegar a ${kg(plan.pesoMetaKg)} kg${plan.semanasEstimadas ? ` em umas ${plan.semanasEstimadas} semanas` : ''}`;
  const protOk = plan.proteinaPorRefeicaoG >= protMin && plan.refeicoesPorDia >= 4;

  return (
    <>
      {/* A meta e de onde ela vem */}
      <Stage style={{ padding: space.xl, gap: space.lg }}>
        <View style={{ gap: 2 }}>
          <T tone="stageMuted">Coma por dia</T>
          <Row style={{ alignItems: 'baseline', gap: space.sm }}>
            <T variant="display" tone="stage" style={{ fontSize: 52, lineHeight: 58 }}>{fmt(plan.caloriasMeta)}</T>
            <T variant="heading" tone="stageMuted">kcal</T>
          </Row>
          <T tone="stage" style={{ fontSize: 17 }}>{objetivo}</T>
        </View>

        <Row style={{ backgroundColor: c.stage2, borderRadius: radius.lg, paddingVertical: space.md, paddingHorizontal: space.sm, justifyContent: 'space-around' }}>
          <View style={{ alignItems: 'center' }}>
            <T variant="heading" tone="stage">{fmt(plan.gastoTotalKcal)}</T>
            <T variant="small" tone="stageMuted">você gasta</T>
          </View>
          <T variant="heading" tone="stageMuted">{diferenca > 0 ? '−' : '+'}</T>
          <View style={{ alignItems: 'center' }}>
            <T variant="heading" tone="stage">{fmt(Math.abs(diferenca))}</T>
            <T variant="small" tone="stageMuted">{plan.objetivo === 'perder' ? 'para emagrecer' : plan.objetivo === 'ganhar' ? 'para ganhar' : 'de diferença'}</T>
          </View>
          <T variant="heading" tone="stageMuted">=</T>
          <View style={{ alignItems: 'center' }}>
            <T variant="heading" style={{ color: '#8FA6FF' }}>{fmt(plan.caloriasMeta)}</T>
            <T variant="small" tone="stageMuted">sua meta</T>
          </View>
        </Row>
        {plan.ajusteKcal ? (
          <T variant="small" tone="stageMuted">{`Já inclui ${plan.ajusteKcal > 0 ? '+' : '−'}${fmt(Math.abs(plan.ajusteKcal))} kcal dos ajustes pelo seu peso real.`}</T>
        ) : null}
      </Stage>

      {/* Macros: três números grandes */}
      <Card style={{ gap: space.md }}>
        <T variant="heading" style={{ fontSize: 19 }}>Divida assim</T>
        <Row style={{ alignItems: 'flex-start', gap: space.md }}>
          {[
            { k: 'proteina' as const, label: 'Proteína', g: plan.proteinaG },
            { k: 'carbo' as const, label: 'Carboidrato', g: plan.carboG },
            { k: 'gordura' as const, label: 'Gordura', g: plan.gorduraG },
          ].map((m) => (
            <View key={m.k} style={{ flex: 1, gap: 6 }}>
              <View style={{ height: 6, borderRadius: 3, backgroundColor: COR[m.k] }} />
              <T variant="big" style={{ fontSize: 26 }}>{`${m.g} g`}</T>
              <T muted>{m.label}</T>
            </View>
          ))}
        </Row>
        <Divider />
        <Row style={{ gap: space.md, alignItems: 'flex-start' }}>
          <Ionicons name={protOk ? 'checkmark-circle' : 'alert-circle-outline'} size={22} color={protOk ? c.good : c.warn} />
          <View style={{ flex: 1, gap: 2 }}>
            <T variant="heading">{`${plan.proteinaPorRefeicaoG} g de proteína em cada refeição`}</T>
            <T muted variant="small">
              {protOk
                ? `${plan.refeicoesPorDia} refeições por dia. O mínimo indicado é ${protMin} g por refeição.`
                : `O indicado é pelo menos ${protMin} g por refeição, em 4 ou mais refeições.`}
            </T>
          </View>
        </Row>
      </Card>

      {/* Ajuste da semana */}
      <Card style={{ gap: space.md }}>
        <View style={{ gap: 2 }}>
          <T variant="heading" style={{ fontSize: 19 }}>Ajuste da semana</T>
          <T muted>A fórmula é uma estimativa. Pelo seu peso real, o app diz se a meta precisa mudar.</T>
        </View>
        {ajuste.status === 'poucos-dados' ? (
          <>
            {[
              { feito: Math.min(ajuste.pesagens, MIN_WEIGH_INS), total: MIN_WEIGH_INS, texto: `Pese-se ${MIN_WEIGH_INS} vezes`, sub: `${Math.min(ajuste.pesagens, MIN_WEIGH_INS)} de ${MIN_WEIGH_INS} pesagens` },
              { feito: Math.min(ajuste.dias, MIN_TREND_DAYS), total: MIN_TREND_DAYS, texto: 'Ao longo de 2 semanas', sub: `${Math.min(ajuste.dias, MIN_TREND_DAYS)} de ${MIN_TREND_DAYS} dias entre a primeira e a última` },
            ].map((p) => (
              <Row key={p.texto} style={{ gap: space.md }}>
                <Ionicons name={p.feito >= p.total ? 'checkmark-circle' : 'ellipse-outline'} size={22} color={p.feito >= p.total ? c.good : c.textFaint} />
                <View style={{ flex: 1, gap: 4 }}>
                  <Row style={{ justifyContent: 'space-between' }}>
                    <T variant="heading">{p.texto}</T>
                    <T variant="small" muted>{`${p.feito}/${p.total}`}</T>
                  </Row>
                  <View style={{ height: 6, borderRadius: 3, backgroundColor: c.surfaceAlt, overflow: 'hidden' }}>
                    <View style={{ width: `${(p.feito / p.total) * 100}%`, height: 6, borderRadius: 3, backgroundColor: c.accent }} />
                  </View>
                  <T variant="small" muted>{p.sub}</T>
                </View>
              </Row>
            ))}
            <Button title="Registrar peso de hoje" onPress={() => router.push('/perfil/medidas')} />
          </>
        ) : (
          <>
            <Row style={{ gap: space.md }}>
              <View style={{ flex: 1, backgroundColor: c.surfaceAlt, borderRadius: radius.md, padding: space.md }}>
                <T variant="big" style={{ fontSize: 22 }}>{kgSem(ajuste.ritmoKgSemana).replace(' kg/sem', ' kg')}</T>
                <T variant="small" muted>por semana, seu ritmo</T>
              </View>
              <View style={{ flex: 1, backgroundColor: c.surfaceAlt, borderRadius: radius.md, padding: space.md }}>
                <T variant="big" style={{ fontSize: 22 }}>{kgSem(ajuste.alvoKgSemana).replace(' kg/sem', ' kg')}</T>
                <T variant="small" muted>por semana, o alvo</T>
              </View>
            </Row>
            {ajuste.status === 'no-rumo' ? (
              <Row style={{ gap: space.sm }}>
                <Ionicons name="checkmark-circle" size={22} color={c.good} />
                <T variant="heading" style={{ color: c.good }}>No rumo. Continue com a mesma meta.</T>
              </Row>
            ) : (
              <>
                <T variant="heading">
                  {`${ajuste.ajusteKcal > 0 ? 'Suba' : 'Baixe'} ${fmt(Math.abs(ajuste.ajusteKcal))} kcal: de ${fmt(plan.caloriasMeta)} para ${fmt(plan.caloriasMeta + ajuste.ajusteKcal)} por dia.`}
                </T>
                <Button title="Aplicar ajuste" onPress={aplicar} />
              </>
            )}
            <T variant="small" faint>
              {ajuste.gastoRealKcal
                ? `Conta feita com o seu diário (${consumo.dias} dias, média de ${fmt(consumo.mediaKcal)} kcal) e o seu peso. Gasto real estimado: ${fmt(ajuste.gastoRealKcal)} kcal.`
                : 'Conta feita pelo seu peso. Preenchendo o diário em 5 dias ou mais, ela usa o que você comeu de verdade.'}
            </T>
          </>
        )}
      </Card>

      <T variant="small" muted>Estimativa por fórmula, corrigida pelo seu peso real. Não substitui acompanhamento com nutricionista.</T>
      <Button variant="secondary" title="Refazer minha meta" onPress={onRefazer} />
      <Button
        variant="danger"
        title="Apagar dieta"
        onPress={() =>
          Alert.alert('Apagar dieta?', 'Apaga as metas e o cardápio. O diário dos dias continua salvo.', [
            { text: 'Cancelar', style: 'cancel' },
            { text: 'Apagar', style: 'destructive', onPress: () => deleteDietPlan(uid).catch(() => {}) },
          ])
        }
      />
    </>
  );
}

// ---------- Cardápio ----------

function Cardapio({ plan, uid }: { plan: DietPlan; uid: string }) {
  const { profile } = useAuth();
  const online = useOnline();
  const [gerando, setGerando] = useState(false);
  const [erro, setErro] = useState('');
  const [trocando, setTrocando] = useState<{ r: number; i: number } | null>(null);
  const card = plan.cardapio;
  const desatualizado = !!card && Math.abs(card.totais.kcal - plan.caloriasMeta) / plan.caloriasMeta > 0.05;

  async function gerar() {
    if (!online) return setErro('O cardápio é montado pela IA e precisa de internet. O diário, a água e o plano funcionam sem.');
    if (!(await garantirAutorizacaoIA(uid, profile))) return;
    setErro('');
    setGerando(true);
    try {
      const { cardapio } = await suggestMeals(plan);
      await saveDietPlan(uid, { ...plan, cardapio });
    } catch (e) {
      setErro(String((e as Error).message ?? e));
    } finally {
      setGerando(false);
    }
  }

  function trocar(novo: CardapioItem) {
    if (!card || !trocando) return;
    const refeicoes = card.refeicoes.map((r, ri) => {
      if (ri !== trocando.r) return r;
      const itens = r.itens.map((it, ii) => (ii === trocando.i ? novo : it));
      return { ...r, itens, ...sumMacros(itens) };
    });
    const totais = sumMacros(refeicoes);
    saveDietPlan(uid, {
      ...plan,
      cardapio: { ...card, refeicoes, totais, desvioKcalPct: Math.round(((totais.kcal - plan.caloriasMeta) / plan.caloriasMeta) * 1000) / 10 },
    }).catch(() => {});
    setTrocando(null);
  }

  const atual = trocando && card ? card.refeicoes[trocando.r]?.itens[trocando.i] : undefined;
  const opcoes = atual ? swapOptions(atual) : [];

  return (
    <>
      {gerando ? (
        <Card>
          <T muted>Montando um dia com a tabela TACO e ajustando as gramas para bater calorias e proteína…</T>
        </Card>
      ) : null}
      {!card && !gerando ? (
        <Card style={{ gap: space.sm }}>
          <T variant="heading">Um dia de exemplo dentro da sua meta</T>
          <T muted>A IA escolhe as combinações de alimentos; o app calcula as gramas de cada refeição para bater as calorias e a proteína.</T>
          <Button title="Montar cardápio" onPress={gerar} />
        </Card>
      ) : null}
      {card && !gerando ? (
        <>
          {desatualizado ? <T variant="small" tone="warn">Este cardápio foi feito para outra meta. Gere outro.</T> : null}
          {card.refeicoes.map((r, ri) => (
            <Card key={`${r.nome}-${ri}`} style={{ gap: space.sm }}>
              <Row style={{ justifyContent: 'space-between' }}>
                <T variant="heading" style={{ fontSize: 18 }}>{r.nome}</T>
                <T muted>{`${fmt(r.kcal)} kcal, ${fmt(r.proteinaG)} g de proteína`}</T>
              </Row>
              {r.itens.map((it, ii) => {
                const sel = trocando?.r === ri && trocando.i === ii;
                return (
                  <Pressable key={`${it.tacoId}-${ii}`} accessibilityRole="button" accessibilityHint="Trocar por equivalente" onPress={() => setTrocando(sel ? null : { r: ri, i: ii })}>
                    <Row style={{ gap: space.sm, paddingVertical: 2 }}>
                      <T style={{ flex: 1, color: sel ? c.accent : c.text }} numberOfLines={1}>{it.nome}</T>
                      <T muted variant="small">{`${it.gramas} g`}</T>
                      <Ionicons name="swap-horizontal" size={18} color={c.accentText} />
                    </Row>
                  </Pressable>
                );
              })}
              {trocando?.r === ri && atual ? (
                <View style={{ backgroundColor: c.accentSoft, borderRadius: 14, padding: space.md, gap: 2 }}>
                  <T variant="small" accent>{`Troca com as mesmas ${fmt(atual.kcal)} kcal (hoje ${fmt(atual.proteinaG)} g de proteína):`}</T>
                  {opcoes.map((o) => (
                    <Pressable key={o.tacoId} onPress={() => trocar(o)} style={({ pressed }) => ({ paddingVertical: 6, opacity: pressed ? 0.6 : 1 })}>
                      <Row>
                        <T style={{ flex: 1 }} numberOfLines={1}>{o.nome}</T>
                        <T variant="small" muted>{`${o.gramas} g, ${fmt(o.proteinaG)} g de proteína`}</T>
                      </Row>
                    </Pressable>
                  ))}
                  {opcoes.length === 0 ? <T muted>Sem equivalentes na mesma categoria.</T> : null}
                </View>
              ) : null}
            </Card>
          ))}
          <T variant="small" muted>
            {`Total ${fmt(card.totais.kcal)} kcal e ${fmt(card.totais.proteinaG)} g de proteína. Toque num alimento para trocar por outro da mesma categoria com as mesmas calorias. Valores da TACO.`}
          </T>
          <Button
            title="Usar como minhas refeições padrão"
            onPress={() =>
              Alert.alert('Usar o cardápio como padrão?', 'As refeições do cardápio passam a aparecer todo dia na aba Hoje. Você marca o que comeu e muda o que quiser.', [
                { text: 'Cancelar', style: 'cancel' },
                {
                  text: 'Usar',
                  onPress: () =>
                    saveDietPlan(uid, {
                      ...plan,
                      refeicoesPadrao: paraSalvar(Array.from({ length: plan.refeicoesPorDia }, (_, k) => (card.refeicoes[k]?.itens ?? []).map((x) => ({ ...x })))),
                      atualizadoEm: Date.now(),
                    }).catch((e) => setErro(String((e as Error).message ?? e))),
                },
              ])
            }
          />
          <Button variant="secondary" title="Gerar outro cardápio" onPress={gerar} />
        </>
      ) : null}
      {erro ? <T variant="small" tone="bad">{erro}</T> : null}
    </>
  );
}

// ---------- tela ----------

type Aba = 'hoje' | 'plano' | 'cardapio';

export default function Dieta() {
  const { user, profile } = useAuth();
  const atual = useDietPlan(user?.uid);
  const [editando, setEditando] = useState(false);
  const [aba, setAba] = useState<Aba>('hoje');

  const [sexo, setSexo] = useState<Sex | undefined>(profile?.sexo);
  const [idade, setIdade] = useState(profile ? String(ageFrom(profile.nascimento)) : '');
  const [altura, setAltura] = useState(profile ? String(profile.alturaCm) : '');
  const [peso, setPeso] = useState(profile ? String(profile.pesoKg).replace('.', ',') : '');
  const [meta, setMeta] = useState('');
  const [objetivo, setObjetivo] = useState<DietGoal>();
  const [atividade, setAtividade] = useState<ActivityLevel>('leve');
  const [refeicoes, setRefeicoes] = useState('4');
  const [restricoes, setRestricoes] = useState('');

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

  function calcular() {
    if (!user || !previa) return;
    // Meta nova começa sem ajustes: o ritmo real é medido de novo a partir daqui.
    saveDietPlan(user.uid, { ...previa, atualizadoEm: Date.now() }).catch((e) => Alert.alert('Não deu pra salvar', String((e as Error).message ?? e)));
    setEditando(false);
    setAba('cardapio');
  }

  if (atual && user && !editando) {
    return (
      <Screen abas>
        <Header subtitle={`Meta de ${fmt(atual.caloriasMeta)} kcal por dia`} title="Dieta" />
        <Segmented
          value={aba}
          onChange={setAba}
          options={[
            { value: 'hoje', label: 'Hoje' },
            { value: 'plano', label: 'Plano' },
            { value: 'cardapio', label: 'Cardápio' },
          ]}
        />
        {aba === 'hoje' ? <Hoje plan={atual} uid={user.uid} /> : null}
        {aba === 'plano' ? <Plano plan={atual} uid={user.uid} onRefazer={() => setEditando(true)} /> : null}
        {aba === 'cardapio' ? <Cardapio plan={atual} uid={user.uid} /> : null}
      </Screen>
    );
  }

  return (
    <Screen abas footer={<Button title="Calcular minha meta" onPress={calcular} disabled={!pronto} />}>
      <Header subtitle="Dieta" title={atual ? 'Refazer a meta' : 'Monte sua meta'} right={atual ? <Button variant="ghost" small title="Cancelar" onPress={() => setEditando(false)} /> : undefined} />
      <View style={{ gap: space.xs }}>
        <T muted>Calorias e macros saem de fórmula com fonte. Depois o app corrige a meta pelo seu peso real, semana a semana.</T>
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
      {idade && !idadeOk ? <T variant="small" tone="bad">{`As fórmulas foram validadas em adultos. Abaixo de ${MIN_DIET_AGE} anos, procure um nutricionista.`}</T> : null}
      {!direcaoOk ? (
        <T variant="small" tone="bad">{objetivo === 'perder' ? 'Para perder gordura, o peso meta precisa ser menor que o atual.' : 'Para ganhar massa, o peso meta precisa ser maior que o atual.'}</T>
      ) : null}

      <Segmented label="Objetivo" value={objetivo} onChange={setObjetivo} options={[{ value: 'perder', label: 'Perder gordura' }, { value: 'manter', label: 'Manter' }, { value: 'ganhar', label: 'Ganhar massa' }]} />
      <Segmented
        label="Atividade fora da academia"
        value={atividade}
        onChange={setAtividade}
        options={(Object.keys(ACTIVITY_LABEL) as ActivityLevel[]).map((k) => ({ value: k, label: ACTIVITY_LABEL[k].split(':')[0] }))}
      />
      <T variant="small" muted style={{ marginTop: -space.sm }}>{ACTIVITY_LABEL[atividade].split(': ')[1]}</T>
      <Segmented label="Refeições por dia" value={refeicoes} onChange={setRefeicoes} options={['3', '4', '5', '6'].map((v) => ({ value: v, label: v }))} />
      {refeicoes === '3' ? <T variant="small" muted style={{ marginTop: -space.sm }}>Com 4 ou mais refeições fica mais fácil chegar a 0,4 g/kg de proteína em cada uma.</T> : null}
      <Input label="Restrições e alimentos que não come" value={restricoes} onChangeText={setRestricoes} placeholder="Ex.: sem lactose, não gosto de peixe" maxLength={200} />

      {previa ? (
        <Card highlight style={{ gap: space.xs }}>
          <T variant="field" accent>Prévia</T>
          <T variant="big">{`${fmt(previa.caloriasMeta)} kcal e ${previa.proteinaG} g de proteína`}</T>
          <T muted variant="small">{`Gasto estimado de ${fmt(previa.gastoTotalKcal)} kcal por dia. ${previa.proteinaPorRefeicaoG} g de proteína por refeição.`}</T>
        </Card>
      ) : null}
    </Screen>
  );
}
