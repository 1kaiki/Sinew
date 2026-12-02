import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { BackHeader, Button, Card, Row, Screen, Stage, T } from '@/components/ui';
import { Alert } from '@/lib/alert';
import { createPairCode, unpairDevice } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useDevices } from '@/lib/db';
import { tempoDesde } from '@/lib/format';
import { c, radius, space } from '@/theme/tokens';

// Pareamento (docs/telas/16-Relogio.png): o app gera um código de 6 dígitos
// (vale 10 minutos). O usuário digita esse código nas configurações do Sinew
// dentro do app do relógio no celular. O Side Service troca o código por um token do
// dispositivo, e a partir daí o relógio envia os treinos para esta conta.

const PASSOS = [
  'Instale o Sinew no seu smartwatch pelo app do relógio no celular.',
  'Toque em Gerar código.',
  'No app do relógio, abra o Sinew → Configurações e digite o código.',
  'Abra o Sinew no relógio. Os treinos chegam sozinhos.',
];

function Relogio() {
  return (
    <View style={{ alignItems: 'center' }}>
      <View style={{ width: 70, height: 22, backgroundColor: '#26304A', borderTopLeftRadius: 8, borderTopRightRadius: 8 }} />
      <Row style={{ gap: 0 }}>
        <View style={{ width: 132, height: 160, borderRadius: 34, backgroundColor: '#26304A', padding: 10 }}>
          <View style={{ flex: 1, backgroundColor: '#000', borderRadius: 26, alignItems: 'center', justifyContent: 'center', gap: 12 }}>
            <T variant="heading" style={{ color: '#8FA6FF', letterSpacing: 0.5 }}>SINEW</T>
            <View style={{ width: 86, height: 36, borderRadius: 18, backgroundColor: c.accent }} />
          </View>
        </View>
        <View style={{ width: 6, height: 26, backgroundColor: '#26304A', borderTopRightRadius: 3, borderBottomRightRadius: 3 }} />
      </Row>
      <View style={{ width: 70, height: 22, backgroundColor: '#26304A', borderBottomLeftRadius: 8, borderBottomRightRadius: 8 }} />
    </View>
  );
}

export default function Parear() {
  const { user } = useAuth();
  const { items: devices } = useDevices(user?.uid);
  const [codigo, setCodigo] = useState<string | null>(null);
  const [expira, setExpira] = useState(0);
  const [loading, setLoading] = useState(false);
  const [erro, setErro] = useState('');
  const [removendo, setRemovendo] = useState('');
  const vencido = codigo !== null && expira < Date.now();

  async function gerar() {
    setErro('');
    setLoading(true);
    try {
      const r = await createPairCode();
      setCodigo(r.codigo);
      setExpira(r.expiraEm);
    } catch (e) {
      setErro(`Não deu pra gerar o código: ${String((e as Error).message ?? e)}`);
    } finally {
      setLoading(false);
    }
  }

  // Perdeu ou trocou o relógio: o acesso dele à conta acaba na hora.
  function desparear(id: string) {
    Alert.alert('Desparear este relógio?', 'Ele para de receber seus treinos e de enviar sessões para esta conta. Dá pra parear de novo depois.', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Desparear',
        style: 'destructive',
        onPress: async () => {
          setErro('');
          setRemovendo(id);
          try {
            await unpairDevice(id);
          } catch (e) {
            setErro(`Não deu pra desparear: ${String((e as Error).message ?? e)}`);
          } finally {
            setRemovendo('');
          }
        },
      },
    ]);
  }

  return (
    <Screen>
      <BackHeader title="Parear relógio" />

      <Stage style={{ padding: space.xl }}>
        <Row style={{ gap: space.xl }}>
          <Relogio />
          <View style={{ flex: 1, gap: space.xs }}>
            <T tone="stageMuted" style={{ fontSize: 16 }}>Seu código</T>
            {codigo && !vencido ? (
              <>
                <T variant="display" tone="stage" style={{ fontSize: 38, letterSpacing: 4 }} numberOfLines={1}>{codigo}</T>
                <T tone="stageMuted">{`Vale até ${new Date(expira).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`}</T>
              </>
            ) : (
              <T variant="heading" tone="stage">{vencido ? 'Esse código venceu. Gere outro.' : 'Toque em Gerar código.'}</T>
            )}
          </View>
        </Row>
      </Stage>

      <Card style={{ gap: space.lg, paddingVertical: space.xl }}>
        {PASSOS.map((p, i) => (
          <Row key={i} style={{ alignItems: 'flex-start' }}>
            <View style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: c.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
              <T variant="heading" accent>{String(i + 1)}</T>
            </View>
            <T style={{ flex: 1, fontSize: 17, lineHeight: 24 }}>{p}</T>
          </Row>
        ))}
      </Card>

      <Button variant={codigo ? 'secondary' : 'primary'} title={codigo ? 'Gerar outro código' : 'Gerar código'} onPress={gerar} loading={loading} />
      {erro ? <T variant="small" tone="bad">{erro}</T> : null}

      {devices.map((d) => (
        <Card key={d.id}>
          <Row>
            <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: c.good }} />
            <View style={{ flex: 1 }}>
              <T variant="heading">Relógio pareado</T>
              <T muted>{d.ultimoSync ? `Última sincronização ${tempoDesde(d.ultimoSync)}` : `Pareado ${tempoDesde(d.pareadoEm)}, ainda sem sincronizar`}</T>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel="Desparear relógio" onPress={() => desparear(d.id)} disabled={removendo === d.id}>
              <T muted>{removendo === d.id ? 'Removendo…' : 'Desparear'}</T>
            </Pressable>
          </Row>
        </Card>
      ))}
      <View style={{ height: radius.sm }} />
    </Screen>
  );
}
