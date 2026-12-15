import React, { useState } from 'react';
import {
  Alert,
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useAuth } from '../context/AuthContext';
import {
  getApiBaseUrl,
  getApiErrorMessage,
  resetApiBaseUrl,
  setApiBaseUrl,
} from '../service/AuthService';
import { MaterialCommunityIcons } from '@expo/vector-icons';

export default function LoginScreen() {
  const { entrar } = useAuth();
  const [matricula, setMatricula] = useState('');
  const [senha, setSenha] = useState('');
  const [senhaVisivel, setSenhaVisivel] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [carregando, setCarregando] = useState(false);
  const [apiModalVisivel, setApiModalVisivel] = useState(false);
  const [enderecoApi, setEnderecoApi] = useState(getApiBaseUrl());
  const [salvandoApi, setSalvandoApi] = useState(false);

  async function handleLogin() {
    if (!matricula.trim() || !senha) {
      setErro('Informe a matrícula e a senha.');
      return;
    }

    setCarregando(true);
    setErro(null);
    try {
      await entrar(matricula.trim(), senha);
      setMatricula('');
      setSenha('');
    } catch (error) {
      setErro(getApiErrorMessage(error));
    } finally {
      setCarregando(false);
    }
  }

  async function salvarEnderecoApi() {
    setSalvandoApi(true);
    try {
      await setApiBaseUrl(enderecoApi);
      setEnderecoApi(getApiBaseUrl());
      setApiModalVisivel(false);
      setErro(null);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Não foi possível salvar o endereço da API.';
      Alert.alert('Endereço inválido', message);
    } finally {
      setSalvandoApi(false);
    }
  }

  async function usarApiPadrao() {
    setSalvandoApi(true);
    try {
      await resetApiBaseUrl();
      setEnderecoApi(getApiBaseUrl());
      setApiModalVisivel(false);
      setErro(null);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Não foi possível restaurar a API padrão.';
      Alert.alert('Não foi possível alterar a API', message);
    } finally {
      setSalvandoApi(false);
    }
  }

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View style={styles.card}>
        <View style={styles.tituloLinha}>
          <Text style={styles.titulo}>IFPASS</Text>
          <Pressable
            style={styles.botaoApi}
            onPress={() => setApiModalVisivel(true)}
            accessibilityRole="button"
            accessibilityLabel="Configurar endereço da API"
          >
            <Text style={styles.botaoApiTexto}>API</Text>
          </Pressable>
        </View>
        <Text style={styles.subtitulo}>Acesse sua carteirinha</Text>

        <Text style={styles.label}>Matrícula</Text>
        <TextInput
          value={matricula}
          onChangeText={setMatricula}
          placeholder="Digite sua matrícula"
          autoCapitalize="none"
          keyboardType="number-pad"
          editable={!carregando}
          style={styles.input}
        />

        <Text style={styles.label}>Senha</Text>
        <View style={styles.inputSenha}>
          <TextInput
            value={senha}
            onChangeText={setSenha}
            placeholder="Digite sua senha"
            secureTextEntry={!senhaVisivel}
            editable={!carregando}
            style={styles.inputSenhaTexto}
          />
          <Pressable
            onPress={() => setSenhaVisivel((visivel) => !visivel)}
            disabled={carregando}
            style={styles.botaoMostrarSenha}
            accessibilityRole="button"
            accessibilityLabel={senhaVisivel ? 'Ocultar senha' : 'Mostrar senha'}
          >
            <MaterialCommunityIcons
              name={senhaVisivel ? 'eye-off' : 'eye'}
              size={22}
              color="#64748B"
            />
          </Pressable>
        </View>

        {erro ? <Text style={styles.erro} accessibilityRole="alert">{erro}</Text> : null}

        <Pressable
          style={({ pressed }) => [
            styles.botao,
            (carregando || pressed) && styles.botaoDesabilitado,
          ]}
          onPress={handleLogin}
          disabled={carregando}
        >
          {carregando ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <Text style={styles.botaoTexto}>Entrar</Text>
          )}
        </Pressable>
      </View>

      <Modal
        visible={apiModalVisivel}
        transparent
        animationType="fade"
        onRequestClose={() => setApiModalVisivel(false)}
      >
        <View style={styles.modalFundo}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitulo}>Endereço da API</Text>
            <Text style={styles.modalDescricao}>
              Informe o IP e a porta do computador que executa a API. O celular e o computador
              precisam estar na mesma rede Wi-Fi, e a API deve aceitar conexões pela rede local.
            </Text>
            <TextInput
              value={enderecoApi}
              onChangeText={setEnderecoApi}
              placeholder="192.168.1.10:5000"
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="url"
              editable={!salvandoApi}
              style={styles.input}
              accessibilityLabel="IP e porta da API"
            />
            <View style={styles.modalAcoes}>
              <Pressable
                onPress={() => setApiModalVisivel(false)}
                disabled={salvandoApi}
                style={styles.botaoSecundario}
              >
                <Text style={styles.botaoSecundarioTexto}>Cancelar</Text>
              </Pressable>
              <Pressable
                onPress={() => void usarApiPadrao()}
                disabled={salvandoApi}
                style={styles.botaoSecundario}
              >
                <Text style={styles.botaoSecundarioTexto}>Padrão</Text>
              </Pressable>
              <Pressable
                onPress={() => void salvarEnderecoApi()}
                disabled={salvandoApi}
                style={styles.botaoSalvar}
              >
                {salvandoApi ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={styles.botaoSalvarTexto}>Salvar</Text>
                )}
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    backgroundColor: '#F4F6F8',
    padding: 20,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 20,
  },
  tituloLinha: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  titulo: {
    fontSize: 30,
    fontWeight: '800',
    color: '#2E7D32',
    textAlign: 'center',
  },
  botaoApi: {
    position: 'absolute',
    right: 0,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 8,
    backgroundColor: '#F1F5F9',
  },
  botaoApiTexto: {
    color: '#64748B',
    fontSize: 11,
    fontWeight: '700',
  },
  subtitulo: {
    marginTop: 6,
    marginBottom: 24,
    color: '#64748B',
    textAlign: 'center',
  },
  label: {
    marginBottom: 6,
    color: '#334155',
    fontWeight: '600',
  },
  input: {
    height: 48,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 12,
    marginBottom: 16,
    backgroundColor: '#FFFFFF',
  },
  inputSenha: {
    height: 48,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingLeft: 12,
    paddingRight: 4,
    marginBottom: 16,
    backgroundColor: '#FFFFFF',
  },
  inputSenhaTexto: {
    flex: 1,
    height: '100%',
    paddingHorizontal: 0,
    color: '#1E293B',
  },
  botaoMostrarSenha: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  erro: {
    color: '#B91C1C',
    marginBottom: 12,
  },
  botao: {
    height: 48,
    borderRadius: 10,
    backgroundColor: '#2E7D32',
    alignItems: 'center',
    justifyContent: 'center',
  },
  botaoDesabilitado: {
    opacity: 0.7,
  },
  botaoTexto: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 16,
  },
  modalFundo: {
    flex: 1,
    justifyContent: 'center',
    padding: 20,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
  },
  modalCard: {
    padding: 20,
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
  },
  modalTitulo: {
    marginBottom: 8,
    color: '#1E293B',
    fontSize: 20,
    fontWeight: '700',
  },
  modalDescricao: {
    marginBottom: 16,
    color: '#64748B',
    lineHeight: 20,
  },
  modalAcoes: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    gap: 8,
    marginTop: 4,
  },
  botaoSecundario: {
    paddingHorizontal: 8,
    paddingVertical: 10,
  },
  botaoSecundarioTexto: {
    color: '#475569',
    fontWeight: '600',
  },
  botaoSalvar: {
    minWidth: 72,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
    borderRadius: 8,
    backgroundColor: '#2E7D32',
  },
  botaoSalvarTexto: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
});
