import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
  type User,
} from 'firebase/auth';
import { doc, onSnapshot } from 'firebase/firestore';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

import { DEMO, demoStore } from './demo';
import { auth, db } from './firebase';
import type { Profile } from './types';

interface AuthState {
  user: User | null;
  profile: Profile | null;
  loading: boolean;
  signIn: (email: string, senha: string) => Promise<void>;
  signUp: (email: string, senha: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

// Mantém o usuário logado e o perfil dele sempre atualizados para todas as
// telas. O roteamento (login, onboarding ou app) decide com base nisso.
export function AuthProvider({ children }: { children: ReactNode }) {
  if (DEMO) return <DemoAuth>{children}</DemoAuth>;
  return <FirebaseAuthProvider>{children}</FirebaseAuthProvider>;
}

/** Modo demonstração: usuário fixo, sem login (lib/demo.ts). */
function DemoAuth({ children }: { children: ReactNode }) {
  const [logado, setLogado] = useState(true);
  const [novo, setNovo] = useState(false);
  const [perfil, setPerfil] = useState(demoStore.profile());
  useEffect(() => demoStore.subscribe(() => {
    setPerfil(demoStore.profile());
    setNovo(false);
  }), []);
  const value: AuthState = {
    user: logado ? ({ uid: 'demo', email: 'demo@sinew.app' } as User) : null,
    // "Criar conta" no modo demonstração abre o cadastro (sem salvar nada).
    profile: logado && !novo ? perfil : null,
    loading: false,
    signIn: async () => {
      setNovo(false);
      setLogado(true);
    },
    signUp: async () => {
      setNovo(true);
      setLogado(true);
    },
    logout: async () => setLogado(false),
  };
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

function FirebaseAuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => onAuthStateChanged(auth, (u) => {
    setUser(u);
    if (!u) {
      setProfile(null);
      setLoading(false);
    }
  }), []);

  useEffect(() => {
    if (!user) return;
    setLoading(true);
    return onSnapshot(
      doc(db, 'users', user.uid),
      (snap) => {
        setProfile(snap.exists() ? (snap.data() as Profile) : null);
        setLoading(false);
      },
      () => setLoading(false),
    );
  }, [user]);

  const value: AuthState = {
    user,
    profile,
    loading,
    signIn: async (email, senha) => {
      await signInWithEmailAndPassword(auth, email.trim(), senha);
    },
    signUp: async (email, senha) => {
      await createUserWithEmailAndPassword(auth, email.trim(), senha);
    },
    logout: () => signOut(auth),
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth precisa estar dentro de <AuthProvider>');
  return ctx;
}
