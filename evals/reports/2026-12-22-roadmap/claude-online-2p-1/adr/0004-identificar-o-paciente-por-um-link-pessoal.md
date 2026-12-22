# 0004. Identificar o paciente por um link pessoal

Estado: proposta  
Data: 2026-12-22

## Contexto

O sistema precisa saber quem é o paciente antes de mostrar ou alterar sessões (RF-14). A maioria tem de 60 a 70 anos e pouca prática com o celular. O WhatsApp abre o endereço sozinho para montar a prévia, então abrir o link não pode marcar nem cancelar nada. Um horário de fisioterapia pode ser dado de saúde, que a LGPD trata como sensível. Falta a clínica responder à PA-10: como o paciente se identifica ao abrir o link. Esta ADR só passa a aceita depois dessa resposta.

## Decisão

A recepção gera para cada paciente um link com um código aleatório de pelo menos 128 bits e o envia a ele. Quando o link é aberto, a aplicação troca o código por um cookie de sessão e leva o navegador a um endereço sem o código. O banco guarda só o hash do código, e o código não vai para os registros da aplicação. A recepção pode cancelar o link e gerar outro. Marcar e cancelar exigem um toque num botão. A tela mostra só o primeiro nome, os horários e, se a clínica quiser, o saldo (PA-15).

## Alternativas consideradas

- Número do celular mais código de uso único: É mais protegido contra link encaminhado, mas pede que a pessoa copie um código a cada entrada. É a troca natural se a clínica achar o link arriscado.
- Usuário e senha: O paciente teria de memorizar um segredo, e a recepção passaria a recuperar senhas.
- CPF ou telefone mais data de nascimento: Outras pessoas podem conhecer esses dados, então eles não provam quem abriu o link.

## Consequências

- O paciente entra sem senha e sem digitar código.
- Quem receber o link encaminhado vê e altera as sessões daquele paciente. A clínica precisa aceitar esse risco.
- Quem perder o link precisa pedir outro à recepção.
- A recepção precisa de uma tela para gerar e cancelar links.
- Se a clínica escolher outra forma de identificação, uma nova ADR substitui esta.

## Origem

Decisão D-04 da arquitetura.

**RF-14.** Quando o paciente abrir o link, o sistema deve identificar quem ele é antes de mostrar ou alterar as sessões dele.

Inferido: nenhuma fala o sustenta, ver as perguntas em aberto dos requisitos.

**RF-01.** Quando o paciente abrir o link de agendamento, o sistema deve mostrar a tela de marcação no navegador do celular, sem pedir a instalação de aplicativo.

> Marina: "É, faz mais sentido. Esquece o aplicativo de loja, então. Vamos de link."

Marina, reunião 2026-01-12-1000 `01:43`

**RF-03.** Quando o paciente for marcar uma sessão pelo link, o sistema deve mostrar só os horários livres do fisioterapeuta definido para ele.

> Marina: "Então, corrigindo: quem define o fisioterapeuta é a recepção, na avaliação. Depois disso, o paciente só escolhe o horário, e só dentro da agenda daquele fisioterapeuta."

Marina, reunião 2026-01-12-1000 `02:52`

_Gerado pelo Lintel de adrs.yaml._
