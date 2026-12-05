# Emulação HCE da matrícula

O HCE é registrado no prebuild Android pelo plugin `plugins/withReactNativeHce.js`.
Ele gera `android/app/src/main/res/xml/aid_list.xml` com o AID `D2760000850101`,
que é o AID NDEF Type 4 implementado internamente pelo `react-native-hce` 0.3.0.
O componente na tela inicial ativa a sessão e publica a matrícula como uma
mensagem NDEF de texto somente para leitura.

Esta implementação não configura um AID proprietário nem envia APDUs arbitrários.
O AID e o formato aceitos pela catraca precisam corresponder ao NDEF Type 4 com
registro de texto; confirme esse protocolo com o fornecedor antes de testar. Se a
catraca exigir outro AID ou estrutura de dados, será necessário outro serviço HCE
nativo que implemente o protocolo dela. HCE também exige Android com suporte
compatível e um build nativo/de desenvolvimento; Expo Go não carrega esse módulo.

A matrícula é transmitida em texto NDEF sem criptografia pelo pacote; não use
esse fluxo sem validar os requisitos de segurança do sistema de acesso.

Os ícones em `assets/images` são provisórios e podem ser substituídos pelos
assets oficiais do IFPASS.

## API e autenticação

O login envia `matricula` e `senha` para `POST /v1/auth/login`. A URL base padrão
é `http://127.0.0.1:5000`; no emulador Android, o app usa
`http://10.0.2.2:5000` para alcançar a mesma API executada no computador.

Para usar outra URL base, configure `EXPO_PUBLIC_API_URL` para Android/iOS e
`EXPO_PUBLIC_API_URL_WEB` para navegador em `.env.local` (sem incluir
`/v1/auth/login`) e reinicie o Expo.

Na rede Wi-Fi atual, o computador está em `192.168.0.102`. Para testar neste
celular, configure `.env.local` com
`EXPO_PUBLIC_API_URL=http://192.168.0.102:5000`. O backend precisa escutar
nesse endereço; veja as instruções de acesso pela rede local no README da API.

O endpoint de login retorna os dados básicos em `usuario` (matrícula, nome e
tipo), sem token de sessão. O perfil fica somente em memória enquanto o app
está aberto; senha e matrícula não são persistidas. Ao sair ou abrir o app, a
sessão anterior é encerrada e os dados de autenticação antigos são removidos,
exigindo um novo login.

Para executar no navegador, a API precisa permitir CORS para a origem do Expo
Web (por exemplo, `http://localhost:8081`) e os cabeçalhos `Content-Type` e os
métodos usados pelo app. Essa autorização é configurada no servidor da API;
não pode ser contornada pelo frontend.
