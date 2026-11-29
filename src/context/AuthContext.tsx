import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { useRouter, useSegments } from 'expo-router';
import { getStoredToken, login, logout, onUnauthorized } from '../service/AuthService';

interface AuthContextValue {
  autenticado: boolean;
  carregando: boolean;
  entrar: (matricula: string, senha: string) => Promise<void>;
  sair: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [autenticado, setAutenticado] = useState(false);
  const [carregando, setCarregando] = useState(true);
  const router = useRouter();
  const segments = useSegments();

  useEffect(() => {
    getStoredToken()
      .then((token) => setAutenticado(Boolean(token)))
      .finally(() => setCarregando(false));
  }, []);

  useEffect(() => onUnauthorized(() => setAutenticado(false)), []);

  useEffect(() => {
    if (carregando) return;

    const naTelaDeLogin = String(segments[0]) === 'login';
    if (!autenticado && !naTelaDeLogin) {
      (router as unknown as { replace: (href: string) => void }).replace('/login');
    } else if (autenticado && naTelaDeLogin) {
      router.replace('/');
    }
  }, [autenticado, carregando, router, segments]);

  const entrar = useCallback(async (matricula: string, senha: string) => {
    await login(matricula, senha);
    setAutenticado(true);
  }, []);

  const sair = useCallback(async () => {
    await logout();
    setAutenticado(false);
  }, []);

  return (
    <AuthContext.Provider value={{ autenticado, carregando, entrar, sair }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth deve ser usado dentro de AuthProvider.');
  return context;
}
