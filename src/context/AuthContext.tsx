import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { useRouter, useSegments } from 'expo-router';
import {
  clearStoredAuthData,
  login,
  logout,
  restoreApiBaseUrl,
  type AuthenticatedUser,
} from '../service/AuthService';

interface AuthContextValue {
  autenticado: boolean;
  carregando: boolean;
  usuario: AuthenticatedUser | null;
  entrar: (matricula: string, senha: string) => Promise<void>;
  sair: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [usuario, setUsuario] = useState<AuthenticatedUser | null>(null);
  const [carregando, setCarregando] = useState(true);
  const router = useRouter();
  const segments = useSegments();
  const autenticado = usuario !== null;

  useEffect(() => {
    let montado = true;
    async function inicializar() {
      try {
        await restoreApiBaseUrl();
      } catch (error) {
        console.error('Não foi possível restaurar o endereço da API:', error);
      }

      try {
        await clearStoredAuthData();
      } catch (error) {
        console.error('Não foi possível limpar os dados antigos da sessão:', error);
      } finally {
        if (montado) setCarregando(false);
      }
    }

    void inicializar();

    return () => {
      montado = false;
    };
  }, []);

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
    const authenticatedUser = await login(matricula, senha);
    setUsuario(authenticatedUser);
  }, []);

  const sair = useCallback(async () => {
    setUsuario(null);
    await logout();
  }, []);

  return (
    <AuthContext.Provider value={{ autenticado, carregando, usuario, entrar, sair }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth deve ser usado dentro de AuthProvider.');
  return context;
}
