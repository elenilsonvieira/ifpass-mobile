import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { api, getStoredUser, login, logout } from '../AuthService';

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
  let originalWindow: typeof globalThis.window | undefined;

  beforeEach(() => {
    originalPlatform = Platform.OS;
    originalWindow = globalThis.window;
    jest.clearAllMocks();
  });

  afterEach(() => {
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

  it('envia as credenciais e armazena somente os dados retornados pela API', async () => {
    jest.mocked(api.post).mockResolvedValue({
      data: { usuario },
    } as never);

    await expect(login(usuario.matricula, 'senha-teste')).resolves.toEqual(usuario);

    expect(api.post).toHaveBeenCalledWith('/v1/auth/login', {
      matricula: usuario.matricula,
      senha: 'senha-teste',
    });
    expect(SecureStore.setItemAsync).toHaveBeenCalledWith(
      'ifpass_authenticated_user',
      JSON.stringify(usuario)
    );
    expect(SecureStore.setItemAsync).not.toHaveBeenCalledWith(
      expect.any(String),
      'senha-teste'
    );
  });

  it('restaura o perfil salvo e o remove ao sair', async () => {
    jest.mocked(SecureStore.getItemAsync).mockResolvedValue(JSON.stringify(usuario));

    await expect(getStoredUser()).resolves.toEqual(usuario);
    await logout();

    expect(SecureStore.deleteItemAsync).toHaveBeenCalledWith(
      'ifpass_authenticated_user'
    );
  });

  it('rejeita resposta de login fora do contrato da API', async () => {
    jest.mocked(api.post).mockResolvedValue({ data: { token: 'token' } } as never);

    await expect(login(usuario.matricula, 'senha-teste')).rejects.toThrow(
      'A API não retornou os dados esperados do usuário.'
    );
    expect(SecureStore.setItemAsync).not.toHaveBeenCalled();
  });

  it('usa sessionStorage no navegador em vez do SecureStore nativo', async () => {
    Object.defineProperty(Platform, 'OS', { configurable: true, value: 'web' });
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      value: { sessionStorage: webSessionStorage },
    });
    jest.mocked(api.post).mockResolvedValue({ data: { usuario } } as never);

    await login(usuario.matricula, 'senha-teste');
    webSessionStorage.getItem.mockReturnValue(JSON.stringify(usuario));
    await expect(getStoredUser()).resolves.toEqual(usuario);
    await logout();

    expect(webSessionStorage.setItem).toHaveBeenCalledWith(
      'ifpass_authenticated_user',
      JSON.stringify(usuario)
    );
    expect(webSessionStorage.removeItem).toHaveBeenCalledWith(
      'ifpass_authenticated_user'
    );
    expect(SecureStore.setItemAsync).not.toHaveBeenCalled();
    expect(SecureStore.getItemAsync).not.toHaveBeenCalled();
  });
});
