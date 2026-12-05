import React, { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useAuth } from '../context/AuthContext';
import { getApiErrorMessage } from '../service/AuthService';

export default function LoginScreen() {
  const { entrar } = useAuth();
  const [matricula, setMatricula] = useState('');
  const [senha, setSenha] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [carregando, setCarregando] = useState(false);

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

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View style={styles.card}>
        <Text style={styles.titulo}>IFPASS</Text>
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
        <TextInput
          value={senha}
          onChangeText={setSenha}
          placeholder="Digite sua senha"
          secureTextEntry
          editable={!carregando}
          style={styles.input}
        />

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
  titulo: {
    fontSize: 30,
    fontWeight: '800',
    color: '#2E7D32',
    textAlign: 'center',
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
});
