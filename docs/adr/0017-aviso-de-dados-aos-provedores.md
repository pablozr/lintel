# 0017. Aviso de dados ao conectar um provedor de IA

Estado: aceita
Data: 2026-12-17

Complementa a ADR-0006 e a ADR-0009.

## Contexto
O áudio nunca sai do notebook (ADR-0009). Já a transcrição, a ata e os requisitos vão inteiros para o provedor escolhido (ADR-0006), e o plano é o de assinatura pessoal de cada um (Claude Pro/Max, ChatGPT). Nos termos de consumidor, o provedor pode usar as conversas para treino se a pessoa não desligar essa opção, e a retenção pode ser longa. O app não tem como impedir isso: o login e as configurações de privacidade são da conta do usuário. O uso de assinatura por apps de terceiros também tem ressalvas nos termos, e as regras mudaram várias vezes em 2026.

## Decisão
- Ao conectar um provedor pela primeira vez (e quando ele mudar), o app mostra um aviso que precisa ser aceito:
  - o texto das reuniões (transcrição, ata, requisitos) vai para o provedor; o áudio não;
  - o link da página de privacidade do provedor, recomendando desligar o uso dos dados para treino;
  - o lembrete de que o uso da assinatura num app de terceiros é pessoal e sujeito aos termos do provedor.
- O aceite fica gravado nas configurações, com a data e o provedor. O aviso volta se o texto dele mudar.
- O app não tenta checar nem mudar a configuração de privacidade da conta.

## Alternativas consideradas
- Nada: o usuário assume que "tudo é local" e manda dados de cliente para um plano de consumidor sem saber.
- Bloquear provedores de consumidor: inviabiliza o app, que existe para usar as assinaturas (ADR-0006).
- Checar a configuração de treino pela API do provedor: não existe API para isso.

## Consequências
- A promessa do app fica honesta: o áudio é local, o texto vai para o provedor que você escolheu.
- A responsabilidade pela configuração da conta é do usuário, e isso fica registrado.
- Se a empresa exigir mais, o caminho é um adapter com plano empresarial ou chave de API no mesmo `AgentPort` (ADR-0006), ou um modelo local.
