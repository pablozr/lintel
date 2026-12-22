# 0005. Usar a API oficial do WhatsApp com um número próprio do sistema

Estado: aceita  
Data: 2026-12-22

## Contexto

O paciente deve receber o lembrete no WhatsApp e responder ali mesmo se confirma ou cancela (RF-07, RF-08, RF-09). Dois pacientes podem usar o mesmo celular. A recepção já usa um número no aplicativo do WhatsApp e precisa mantê-lo. Às 8h da véspera, uma sessão às 7h já está a menos de 24 horas. Até a clínica responder à PA-08, vale a suposição de que cancelar pelo lembrete nesse prazo conta como falta. A resposta pode mudar essa regra, não a escolha da API.

## Decisão

A aplicação usa a WhatsApp Cloud API, da Meta, com um número só do sistema. O lembrete é um modelo aprovado pela Meta, com os botões Confirmo e Cancelo. A resposta chega num endereço da aplicação, que confere a assinatura, ignora repetições e atualiza a sessão. O identificador do lembrete original, que vem na resposta ao botão, indica a sessão certa. Texto digitado, como "confirmo" ou "cancelo", só vale se for claro e houver um único lembrete aberto naquele número. Nos outros casos, o sistema pede para tocar no botão ou ligar para a recepção. O cancelamento segue a RN-03 pela hora da resposta e avisa o paciente quando contar como falta.

## Alternativas consideradas

- Provedor intermediário, como a Twilio: Cobra uma taxa por mensagem além da tarifa da Meta e não atende nenhum requisito a mais.
- Biblioteca não oficial que imita o WhatsApp Web: Os termos do WhatsApp vetam mensagens automáticas sem autorização, e o número pode ser banido.
- Usar o número atual da clínica no aplicativo e na API: Exige um parceiro da Meta que ofereça essa modalidade. Fora dela, o número sai do aplicativo que a recepção usa.

## Consequências

- A recepção mantém o número atual no aplicativo.
- O paciente recebe o lembrete de um número que ainda não conhece.
- A Meta cobra por mensagem entregue e precisa aprovar o texto antes do uso.
- A clínica precisa registrar que o paciente aceitou receber mensagens.
- Se a Meta sair do ar ou bloquear o número, os lembretes e os links não chegam. A marcação pela recepção continua funcionando.

## Origem

Decisão D-05 da arquitetura.

**RF-07.** Quando chegar o dia anterior a uma sessão marcada, o sistema deve enviar um lembrete ao paciente pelo WhatsApp, sem ação da recepção.

> Marina: "A Joana manda mensagem na véspera, quando dá tempo. Eu queria que o sistema mandasse sozinho, pelo WhatsApp, no dia anterior. E que a pessoa pudesse responder ali mesmo: confirmo ou cancelo."

Marina, reunião 2026-01-12-1000 `04:32`

**RF-08.** Quando o paciente responder ao lembrete que confirma, o sistema deve registrar a sessão como confirmada.

> Marina: "A Joana manda mensagem na véspera, quando dá tempo. Eu queria que o sistema mandasse sozinho, pelo WhatsApp, no dia anterior. E que a pessoa pudesse responder ali mesmo: confirmo ou cancelo."

Marina, reunião 2026-01-12-1000 `04:32`

**RF-09.** Quando o paciente responder ao lembrete que cancela, o sistema deve cancelar a sessão.

> Marina: "A Joana manda mensagem na véspera, quando dá tempo. Eu queria que o sistema mandasse sozinho, pelo WhatsApp, no dia anterior. E que a pessoa pudesse responder ali mesmo: confirmo ou cancelo."

Marina, reunião 2026-01-12-1000 `04:32`

**RN-03.** Cancelamento com menos de 24 horas de antecedência conta como falta.

> Marina: "Hoje a gente pede pra avisar com vinte e quatro horas de antecedência. Se cancelar antes disso, tudo bem, não cobra nada. Se cancelar com menos de vinte e quatro horas, ou não vier, conta como falta."

Marina, reunião 2026-01-12-1000 `03:23`

_Gerado pelo Lintel de adrs.yaml._
