import * as SecureStore from 'expo-secure-store';
import axios, { AxiosError } from 'axios';
import { Platform } from 'react-native';

const TOKEN_KEY = 'ifpass_auth_token';
const unauthorizedListeners = new Set<() => void>();

export function onUnauthorized(listener: () => void): () => void {
  unauthorizedListeners.add(listener);
  return () => unauthorizedListeners.delete(listener);
}

function getDefaultApiUrl(): string {
  if (Platform.OS === 'android') return 'http://10.0.2.2:3000';
  return 'http://localhost:3000';
}

export const api = axios.create({
  baseURL: process.env.EXPO_PUBLIC_API_URL || getDefaultApiUrl(),
  timeout: 8000,
  headers: { 'Content-Type': 'application/json' },
});

api.interceptors.request.use(async (config) => {
  const token = await SecureStore.getItemAsync(TOKEN_KEY);
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    if (error.response?.status === 401) {
      await SecureStore.deleteItemAsync(TOKEN_KEY);
      unauthorizedListeners.forEach((listener) => listener());
    }
    return Promise.reject(error);
  }
);

export interface LoginResponse {
  token?: string;
  accessToken?: string;
  access_token?: string;
  estudante?: unknown;
  user?: unknown;
}

export function getApiErrorMessage(error: unknown): string {
  if (axios.isAxiosError(error)) {
    const data = error.response?.data as { message?: string | string[] } | undefined;
    if (Array.isArray(data?.message)) return data.message.join('\n');
    if (data?.message) return data.message;
    if (error.code === 'ECONNABORTED') return 'A API demorou muito para responder.';
    if (!error.response) return 'Não foi possível conectar à API. Verifique a URL e a rede.';
  }
  return 'Não foi possível fazer login.';
}

export async function login(matricula: string, senha: string): Promise<string> {
  const { data } = await api.post<LoginResponse>('/auth/login', {
    matricula,
    senha,
  });

  const token = data.token || data.accessToken || data.access_token;
  if (!token) {
    throw new Error('A API não retornou um token de acesso.');
  }

  await SecureStore.setItemAsync(TOKEN_KEY, token);
  return token;
}

export async function getStoredToken(): Promise<string | null> {
  return SecureStore.getItemAsync(TOKEN_KEY);
}

export async function logout(): Promise<void> {
  await SecureStore.deleteItemAsync(TOKEN_KEY);
}
