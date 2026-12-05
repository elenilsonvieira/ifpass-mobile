import * as SecureStore from 'expo-secure-store';
import { create, isAxiosError } from 'axios';
import { Platform } from 'react-native';

const TOKEN_KEY = 'ifpass_auth_token';
const USER_KEY = 'ifpass_authenticated_user';

export async function clearStoredAuthData(): Promise<void> {
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined') {
      window.sessionStorage.removeItem(USER_KEY);
      window.sessionStorage.removeItem(TOKEN_KEY);
    }
    return;
  }
  await Promise.all([
    SecureStore.deleteItemAsync(USER_KEY),
    SecureStore.deleteItemAsync(TOKEN_KEY),
  ]);
}

export interface AuthenticatedUser {
  matricula: string;
  nome: string;
  tipo: 'aluno' | 'servidor';
}

function getDefaultApiUrl(): string {
  if (Platform.OS === 'android') return 'http://10.0.2.2:5000';
  return 'http://127.0.0.1:5000';
}

function getApiUrl(): string {
  if (Platform.OS === 'web') {
    return process.env.EXPO_PUBLIC_API_URL_WEB || getDefaultApiUrl();
  }
  return process.env.EXPO_PUBLIC_API_URL || getDefaultApiUrl();
}

export const api = create({
  baseURL: getApiUrl(),
  timeout: 20000,
  headers: { 'Content-Type': 'application/json' },
});

export interface LoginResponse {
  autenticado?: boolean;
  usuario?: unknown;
}

function isAuthenticatedUser(value: unknown): value is AuthenticatedUser {
  if (typeof value !== 'object' || value === null) return false;

  const user = value as Record<string, unknown>;
  return (
    typeof user.matricula === 'string' &&
    typeof user.nome === 'string' &&
    (user.tipo === 'aluno' || user.tipo === 'servidor')
  );
}

export function getApiErrorMessage(error: unknown): string {
  if (isAxiosError(error)) {
    const data = error.response?.data as
      | { erro?: string; message?: string | string[]; mensagem?: string | string[] }
      | undefined;
    const message = data?.mensagem || data?.message;
    if (Array.isArray(message)) return message.join('\n');
    if (message) return message;
    if (data?.erro) return data.erro;
    if (error.code === 'ECONNABORTED') return 'A API demorou muito para responder.';
    if (!error.response) {
      const orientacaoWeb =
        Platform.OS === 'web'
          ? ' Verifique também se a API permite CORS para a origem deste site.'
          : ' Confirme que o celular e o computador estão na mesma rede Wi-Fi e que a API está acessível pela rede local.';
      return `Não foi possível acessar a API em ${api.defaults.baseURL}.${orientacaoWeb}`;
    }
  }
  if (error instanceof Error) return error.message;
  return 'Não foi possível fazer login.';
}

export async function login(matricula: string, senha: string): Promise<AuthenticatedUser> {
  await clearStoredAuthData();
  const { data } = await api.post<LoginResponse>('/v1/auth/login', {
    matricula,
    senha,
  });

  if (data.autenticado !== true || !isAuthenticatedUser(data.usuario)) {
    throw new Error('A API não retornou os dados esperados do usuário.');
  }

  const usuario = {
    matricula: data.usuario.matricula,
    nome: data.usuario.nome,
    tipo: data.usuario.tipo,
  };
  return usuario;
}

export async function logout(): Promise<void> {
  await clearStoredAuthData();
}
