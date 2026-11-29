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
