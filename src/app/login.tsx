import { type ComponentRef, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Alert,
  KeyboardAvoidingView,
  Platform,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';

export default function Login() {
  const router = useRouter();

  const [matricula, setMatricula] = useState('20241014040029');
  const [senha, setSenha] = useState('');
  const [mostrarSenha, setMostrarSenha] = useState(false);
  const [erroValidacao, setErroValidacao] = useState('');

  const senhaInputRef = useRef<ComponentRef<typeof TextInput> | null>(null);

  function entrar() {
    if (!matricula.trim() || !senha.trim()) {
      const mensagem = 'Preencha a matrícula e a senha para continuar.';
      setErroValidacao(mensagem);
      AccessibilityInfo.announceForAccessibility(mensagem);
      Alert.alert('Atenção', mensagem);
      return;
    }

    setErroValidacao('');
    router.replace({
      pathname: '/carteirinha',
      params: { matricula: matricula.trim() },
    });
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar barStyle="dark-content" />
      <KeyboardAvoidingView
        style={styles.container}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={styles.header}>
          <Text style={styles.marca} accessibilityRole="header">
            IFPASS
          </Text>
          <Text style={styles.titulo} accessibilityRole="header">
            Bem-vindo!
          </Text>
          <Text style={styles.subtitulo}>
            Acesse sua carteirinha digital para entrar no campus
          </Text>
        </View>

        <View style={styles.formulario}>
          <Text style={styles.label} nativeID="label-matricula">
            Matrícula
          </Text>
          <TextInput
            style={styles.input}
            placeholder="Digite sua matrícula"
            placeholderTextColor="#64748B"
            value={matricula}
            onChangeText={(texto) => {
              setMatricula(texto);
              if (erroValidacao) setErroValidacao('');
            }}
            keyboardType="numeric"
            autoCapitalize="none"
            returnKeyType="next"
            onSubmitEditing={() => senhaInputRef.current?.focus()}
            accessibilityLabel="Matrícula"
            accessibilityHint="Digite os números da sua matrícula estudantil"
            accessibilityLabelledBy="label-matricula"
          />

          <Text style={styles.label} nativeID="label-senha">
            Senha
          </Text>
          <View style={styles.senhaContainer}>
            <TextInput
              ref={senhaInputRef}
              style={styles.inputSenha}
              placeholder="Digite sua senha"
              placeholderTextColor="#64748B"
              value={senha}
              onChangeText={(texto) => {
                setSenha(texto);
                if (erroValidacao) setErroValidacao('');
              }}
              secureTextEntry={!mostrarSenha}
              returnKeyType="done"
              onSubmitEditing={entrar}
              accessibilityLabel="Senha"
              accessibilityHint="Digite sua senha de acesso"
              accessibilityLabelledBy="label-senha"
            />
            <TouchableOpacity
              style={styles.botaoMostrarSenha}
              onPress={() => setMostrarSenha((prev) => !prev)}
              accessibilityRole="button"
              accessibilityLabel={mostrarSenha ? 'Ocultar senha' : 'Mostrar senha'}
              accessibilityHint="Alterna a visibilidade dos caracteres da senha"
              accessibilityState={{ selected: mostrarSenha }}
              hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
            >
              <Text style={styles.textoMostrarSenha}>
                {mostrarSenha ? 'Ocultar' : 'Mostrar'}
              </Text>
            </TouchableOpacity>
          </View>

          {erroValidacao !== '' && (
            <View
              style={styles.erroBox}
              accessibilityRole="alert"
              accessibilityLiveRegion="assertive"
            >
              <Text style={styles.erroTexto}>{erroValidacao}</Text>
            </View>
          )}

          <TouchableOpacity
            style={styles.botao}
            onPress={entrar}
            activeOpacity={0.8}
            accessibilityRole="button"
            accessibilityLabel="Entrar"
            accessibilityHint="Valida matrícula e senha para abrir sua carteirinha digital"
          >
            <Text style={styles.botaoTexto}>Entrar</Text>
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#F4F6F8',
  },
  container: {
    flex: 1,
    justifyContent: 'center',
    padding: 24,
  },
  header: {
    marginBottom: 32,
  },
  marca: {
    fontSize: 16,
    fontWeight: '800',
    color: '#1B5E20',
    letterSpacing: 1,
    marginBottom: 6,
  },
  titulo: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#0F172A',
  },
  subtitulo: {
    fontSize: 14,
    color: '#475569',
    marginTop: 6,
  },
  formulario: {
    width: '100%',
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
    color: '#1E293B',
    marginBottom: 8,
  },
  input: {
    minHeight: 50,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#94A3B8',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    color: '#0F172A',
    marginBottom: 20,
  },
  senhaContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 50,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#94A3B8',
    borderRadius: 10,
    marginBottom: 20,
  },
  inputSenha: {
    flex: 1,
    minHeight: 50,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    color: '#0F172A',
  },
  botaoMostrarSenha: {
    minHeight: 48,
    minWidth: 68,
    paddingHorizontal: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  textoMostrarSenha: {
    fontSize: 13,
    fontWeight: '700',
    color: '#1B5E20',
  },
  erroBox: {
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#F87171',
    borderRadius: 8,
    padding: 10,
    marginBottom: 14,
  },
  erroTexto: {
    color: '#991B1B',
    fontSize: 13,
    fontWeight: '600',
  },
  botao: {
    minHeight: 52,
    backgroundColor: '#1B5E20',
    padding: 16,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 6,
  },
  botaoTexto: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
});
