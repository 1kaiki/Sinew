import { sendPasswordResetEmail } from 'firebase/auth';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from 'react-native';
import Body, { type ExtendedBodyPart } from 'react-native-body-highlighter';
import { SafeAreaView } from 'react-native-safe-area-context';

import { withBase } from '@/components/BodyMap';
import { Logo } from '@/components/Logo';
import { Button, Input, ScreenStatusBar, T } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { auth } from '@/lib/firebase';
import { body, c, space } from '@/theme/tokens';

// Entrada (docs/telas/17-Login.png). Os dois corpos são decorativos.

function authMessage(code: string) {
  if (code.includes('invalid-credential') || code.includes('wrong-password') || code.includes('user-not-found')) return 'E-mail ou senha incorretos.';
  if (code.includes('email-already-in-use')) return 'Esse e-mail já tem conta. Entre com ele.';
  if (code.includes('weak-password')) return 'A senha precisa de pelo menos 6 caracteres.';
  if (code.includes('invalid-email')) return 'E-mail inválido.';
  if (code.includes('too-many-requests')) return 'Muitas tentativas. Espera uns minutos e tenta de novo.';
  if (code.includes('network-request-failed')) return 'Sem internet. Confere a conexão.';
  return 'Não deu certo. Tenta de novo.';
}

const p = body.stage;
const DECOR: ExtendedBodyPart[] = [
  { slug: 'chest', styles: { fill: p.evoluindo } },
  { slug: 'deltoids', styles: { fill: p.ideal } },
  { slug: 'biceps', styles: { fill: p.ideal } },
  { slug: 'abs', styles: { fill: '#3D57B8' } },
  { slug: 'quadriceps', styles: { fill: p.ideal } },
];
const DECOR_F: ExtendedBodyPart[] = [
  { slug: 'chest', styles: { fill: p.ideal } },
  { slug: 'deltoids', styles: { fill: p.ideal } },
  { slug: 'quadriceps', styles: { fill: p.evoluindo } },
  { slug: 'adductors', styles: { fill: p.ideal } },
];

export default function Login() {
  const { signIn, signUp } = useAuth();
  const [mode, setMode] = useState<'entrar' | 'criar'>('entrar');
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [erro, setErro] = useState('');
  const [aviso, setAviso] = useState('');
  const [loading, setLoading] = useState(false);

  async function submit() {
    setErro('');
    setAviso('');
    setLoading(true);
    try {
      if (mode === 'entrar') await signIn(email, senha);
      else await signUp(email, senha);
    } catch (e) {
      setErro(authMessage(String((e as { code?: string }).code ?? e)));
    } finally {
      setLoading(false);
    }
  }

  async function esqueci() {
    setErro('');
    if (!email.includes('@')) {
      setErro('Digite seu e-mail acima para receber o link.');
      return;
    }
    try {
      await sendPasswordResetEmail(auth, email.trim());
    } catch {
      // Não diz se o e-mail existe ou não, para não expor contas.
    }
    setAviso('Se esse e-mail tiver conta, chega um link para trocar a senha.');
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.stage }}>
      <ScreenStatusBar dark />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ flexGrow: 1, padding: space.xl, gap: space.lg }} keyboardShouldPersistTaps="handled">
          <View style={{ flexDirection: 'row', justifyContent: 'center', gap: space.lg, marginTop: space.md }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <Body data={withBase(DECOR, 'stage')} side="front" gender="male" scale={0.85} border="none" defaultFill={p.base} />
            <Body data={withBase(DECOR_F, 'stage')} side="front" gender="female" scale={0.85} border="none" defaultFill={p.base} />
          </View>

          <View style={{ gap: space.xs }}>
            <Logo altura={44} clara />
            <T tone="stageMuted" style={{ fontSize: 17 }}>Treino no pulso. Evolução que você enxerga.</T>
          </View>

          <View style={{ gap: space.md }}>
            <Input dark value={email} onChangeText={setEmail} placeholder="Seu e-mail" autoCapitalize="none" keyboardType="email-address" autoComplete="email" accessibilityLabel="E-mail" />
            <Input
              dark
              value={senha}
              onChangeText={setSenha}
              placeholder={mode === 'criar' ? 'Crie uma senha (6+ caracteres)' : 'Sua senha'}
              secureTextEntry
              autoComplete={mode === 'entrar' ? 'current-password' : 'new-password'}
              accessibilityLabel="Senha"
              onSubmitEditing={submit}
            />
            {erro ? <T variant="small" style={{ color: '#FF8A80' }}>{erro}</T> : null}
            {aviso ? <T variant="small" tone="stageMuted">{aviso}</T> : null}
          </View>

          <View style={{ flex: 1 }} />
          <View style={{ gap: space.sm }}>
            <Button title={mode === 'entrar' ? 'Entrar' : 'Criar conta'} onPress={submit} loading={loading} disabled={!email.includes('@') || senha.length < 6} />
            <Pressable accessibilityRole="button" onPress={() => setMode(mode === 'entrar' ? 'criar' : 'entrar')} style={{ alignItems: 'center', paddingVertical: space.md }}>
              <T variant="heading" tone="stage">{mode === 'entrar' ? 'Criar conta' : 'Já tenho conta'}</T>
            </Pressable>
            {mode === 'entrar' ? (
              <Pressable accessibilityRole="button" onPress={esqueci} style={{ alignItems: 'center' }}>
                <T tone="stageMuted">Esqueci a senha</T>
              </Pressable>
            ) : null}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
