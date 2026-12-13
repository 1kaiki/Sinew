import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { Avatar } from '@/components/Avatar';
import { Grupo, Linha, Row, Screen, Stage, T } from '@/components/ui';
import { Alert } from '@/lib/alert';
import { useAuth } from '@/lib/auth';
import { saveProfilePhoto, useBodyMetrics, useDevices, useSessions } from '@/lib/db';
import { ageFrom } from '@/lib/diet';
import { diaRelativo, tempoDesde } from '@/lib/format';
import { escolherFotoDePerfil } from '@/lib/foto';
import { weekStreak } from '@/lib/stats';
import { c, space, radius } from '@/theme/tokens';

// Perfil (docs/telas/12-Perfil.png).

const OBJETIVO = { hipertrofia: 'Hipertrofia', forca: 'Força', emagrecimento: 'Emagrecer', condicionamento: 'Condicionamento' };
const NIVEL = { iniciante: 'iniciante', intermediario: 'intermediário', avancado: 'avançado' };

export default function Perfil() {
  const { user, profile, logout } = useAuth();
  const { items: sessions } = useSessions(user?.uid, 120);
  const { items: medidas } = useBodyMetrics(user?.uid);
  const { items: devices } = useDevices(user?.uid);
  const relogio = devices[0];
  const peso = medidas[0]?.pesoKg ?? profile?.pesoKg;
  const nome = profile?.nome ?? 'Você';
  const [trocandoFoto, setTrocandoFoto] = useState(false);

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

  return (
    <Screen abas>
      <Stage style={{ padding: space.xl, marginTop: space.lg, gap: space.lg }}>
        <Row style={{ gap: space.lg }}>
          <Avatar nome={nome} foto={profile?.foto} tamanho={72} cheio editavel onPress={trocarFoto} />
          <View style={{ flex: 1, gap: 2 }}>
            <T variant="title" tone="stage">{nome}</T>
            {profile ? (
              <T tone="stageMuted" style={{ fontSize: 15 }}>{`${OBJETIVO[profile.objetivo]}, ${NIVEL[profile.nivel]}, ${profile.diasPorSemana} treinos por semana`}</T>
            ) : null}
            {trocandoFoto ? (
              <T variant="small" tone="stageMuted">Salvando foto…</T>
            ) : profile?.foto ? (
              <Pressable accessibilityRole="button" onPress={removerFoto} hitSlop={6}>
                <T variant="small" style={{ color: '#8FA6FF', fontWeight: '600' }}>Remover foto</T>
              </Pressable>
            ) : (
              <Pressable accessibilityRole="button" onPress={trocarFoto} hitSlop={6}>
                <T variant="small" style={{ color: '#8FA6FF', fontWeight: '600' }}>Adicionar foto</T>
              </Pressable>
            )}
          </View>
        </Row>
        {profile ? (
          <Row style={{ gap: space.sm, alignItems: 'stretch' }}>
            {[
              { v: String(peso).replace('.', ','), l: 'kg' },
              { v: String(profile.alturaCm), l: 'cm' },
              { v: String(ageFrom(profile.nascimento)), l: 'anos' },
              { v: String(weekStreak(sessions)), l: 'semanas seguidas' },
            ].map((x) => (
              <View key={x.l} style={{ flex: 1, backgroundColor: c.stage2, borderRadius: radius.md, paddingVertical: space.md, paddingHorizontal: 4, alignItems: 'center' }}>
                <T variant="big" tone="stage" style={{ fontSize: 20 }}>{x.v}</T>
                <T variant="small" tone="stageMuted" center>{x.l}</T>
              </View>
            ))}
          </Row>
        ) : null}
      </Stage>

      <T variant="small" muted style={{ fontWeight: '600', marginBottom: -space.sm }}>Corpo e aparelhos</T>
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

      <T variant="small" muted style={{ fontWeight: '600', marginBottom: -space.sm }}>Conta</T>
      <Grupo>
        <Linha icon="options-outline" titulo="Ajustes" sub="Seus dados, objetivo e séries padrão" onPress={() => router.push('/ajustes')} />
        <Linha icon="lock-closed-outline" titulo="Conta e privacidade" sub="E-mail, senha, exportar ou apagar dados" onPress={() => router.push('/conta')} />
      </Grupo>

      <Grupo>
        <Linha icon="log-out-outline" cor={c.bad} titulo="Sair da conta" sub={user?.email ?? undefined} onPress={logout} />
      </Grupo>
    </Screen>
  );
}
