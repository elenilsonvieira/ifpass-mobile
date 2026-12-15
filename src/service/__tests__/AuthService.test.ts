import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import {
  api,
  clearStoredAuthData,
  getApiBaseUrl,
  login,
  logout,
  normalizeApiBaseUrl,
  resetApiBaseUrl,
  restoreApiBaseUrl,
  setApiBaseUrl,
} from '../AuthService';

jest.mock('axios', () => {
  const instance = {
    defaults: { baseURL: 'http://127.0.0.1:5000' },
    post: jest.fn(),
  };

  return {
    __esModule: true,
    create: jest.fn(() => instance),
    isAxiosError: jest.fn(),
    default: {
      create: jest.fn(() => instance),
      isAxiosError: jest.fn(),
    },
  };
});

jest.mock('expo-secure-store', () => ({
  deleteItemAsync: jest.fn().mockResolvedValue(undefined),
  getItemAsync: jest.fn(),
  setItemAsync: jest.fn().mockResolvedValue(undefined),
}));

const usuario = {
  matricula: '202413810024',
  nome: 'Pessoa Teste',
  tipo: 'aluno' as const,
};

const webSessionStorage = {
  getItem: jest.fn<string | null, [string]>(),
  removeItem: jest.fn<void, [string]>(),
  setItem: jest.fn<void, [string, string]>(),
};

describe('AuthService', () => {
  let originalPlatform: string;
  let originalApiBaseUrl: string | undefined;
  let originalWindow: typeof globalThis.window | undefined;

  beforeEach(() => {
    originalPlatform = Platform.OS;
    originalApiBaseUrl = api.defaults.baseURL;
    originalWindow = globalThis.window;
    jest.clearAllMocks();
  });

  afterEach(() => {
    api.defaults.baseURL = originalApiBaseUrl;
    Object.defineProperty(Platform, 'OS', {
      configurable: true,
      value: originalPlatform,
    });
    if (originalWindow) {
      Object.defineProperty(globalThis, 'window', {
        configurable: true,
        value: originalWindow,
      });
    } else {
      Reflect.deleteProperty(globalThis, 'window');
    }
  });

  it('envia as credenciais e mantém o perfil somente em memória', async () => {
    jest.mocked(api.post).mockResolvedValue({
      data: { autenticado: true, usuario },
    } as never);

    await expect(login(usuario.matricula, 'senha-teste')).resolves.toEqual(usuario);

    expect(api.post).toHaveBeenCalledWith('/v1/auth/login', {
      matricula: usuario.matricula,
      senha: 'senha-teste',
    });
    expect(SecureStore.setItemAsync).not.toHaveBeenCalled();
    expect(SecureStore.getItemAsync).not.toHaveBeenCalled();
  });

  it('remove os dados de autenticação antigos ao limpar a sessão', async () => {
    await clearStoredAuthData();
    await logout();

    expect(SecureStore.deleteItemAsync).toHaveBeenCalledWith(
      'ifpass_authenticated_user'
    );
    expect(SecureStore.deleteItemAsync).toHaveBeenCalledWith('ifpass_auth_token');
    expect(SecureStore.getItemAsync).not.toHaveBeenCalled();
    expect(SecureStore.setItemAsync).not.toHaveBeenCalled();
  });

  it('rejeita resposta de login fora do contrato da API', async () => {
    jest.mocked(api.post).mockResolvedValue({ data: { token: 'token' } } as never);

    await expect(login(usuario.matricula, 'senha-teste')).rejects.toThrow(
      'A API não retornou os dados esperados do usuário.'
    );
    expect(SecureStore.setItemAsync).not.toHaveBeenCalled();
  });

  it('não aceita perfil retornado sem confirmação explícita do SUAP', async () => {
    jest.mocked(api.post).mockResolvedValue({
      data: { autenticado: false, usuario },
    } as never);

    await expect(login(usuario.matricula, 'senha-teste')).rejects.toThrow(
      'A API não retornou os dados esperados do usuário.'
    );
    expect(SecureStore.setItemAsync).not.toHaveBeenCalled();
  });

  it('limpa dados antigos do navegador sem persistir perfil ou credenciais', async () => {
    Object.defineProperty(Platform, 'OS', { configurable: true, value: 'web' });
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      value: { sessionStorage: webSessionStorage },
    });
    jest.mocked(api.post).mockResolvedValue({
      data: { autenticado: true, usuario },
    } as never);

    await login(usuario.matricula, 'senha-teste');
    await logout();

    expect(webSessionStorage.removeItem).toHaveBeenCalledWith(
      'ifpass_authenticated_user'
    );
    expect(webSessionStorage.removeItem).toHaveBeenCalledWith('ifpass_auth_token');
    expect(webSessionStorage.setItem).not.toHaveBeenCalled();
    expect(SecureStore.getItemAsync).not.toHaveBeenCalled();
    expect(SecureStore.setItemAsync).not.toHaveBeenCalled();
  });

  it('normaliza IPs sem esquema e rejeita caminhos fora do host da API', () => {
    expect(normalizeApiBaseUrl(' 192.168.1.10:5000/ ')).toBe(
      'http://192.168.1.10:5000'
    );
    expect(() => normalizeApiBaseUrl('192.168.1.10:5000/v1')).toThrow(
      'Informe somente o IP/host e a porta da API, sem caminhos extras.'
    );
  });

  it('atualiza e restaura a URL da API no Android', async () => {
    Object.defineProperty(Platform, 'OS', { configurable: true, value: 'android' });
    jest.mocked(SecureStore.getItemAsync).mockResolvedValue('http://192.168.1.10:5000');

    await setApiBaseUrl('192.168.1.20:5000');
    expect(api.defaults.baseURL).toBe('http://192.168.1.20:5000');
    expect(SecureStore.setItemAsync).toHaveBeenCalledWith(
      'ifpass_api_url',
      'http://192.168.1.20:5000'
    );

    await restoreApiBaseUrl();
    expect(getApiBaseUrl()).toBe('http://192.168.1.10:5000');
  });

  it('remove a URL salva ao restaurar a configuração padrão', async () => {
    Object.defineProperty(Platform, 'OS', { configurable: true, value: 'android' });
    await resetApiBaseUrl();

    expect(SecureStore.deleteItemAsync).toHaveBeenCalledWith('ifpass_api_url');
    expect(getApiBaseUrl()).toBe('http://10.0.2.2:5000');
  });
});
