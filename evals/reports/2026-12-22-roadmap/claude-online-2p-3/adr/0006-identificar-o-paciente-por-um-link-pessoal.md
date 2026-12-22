# 0006. Identificar o paciente por um link pessoal

Estado: proposta  
Data: 2026-12-22

## Contexto

O sistema deve identificar o paciente antes de mostrar ou alterar as sessões dele (RF-14). A maioria dos pacientes tem de 60 a 70 anos e pouca prática com celular. O paciente só marca pelo link depois da avaliação (RN-01). O WhatsApp também visita o link, para gerar a prévia. Esta ADR depende da resposta à PA-10, em que a clínica diz como o paciente se identifica ao abrir o link. A arquitetura supôs que o link pessoal é aceito.

## Decisão

Depois da avaliação, o sistema envia pelo WhatsApp um link com um código aleatório de 128 bits. Ao abrir, a aplicação troca o código por um cookie de sessão e o tira do endereço. O banco guarda só o hash do código, um resumo que não permite recuperá-lo. Abrir o link nunca altera uma sessão. Marcar e cancelar exigem tocar num botão. O link não tem prazo de validade. A recepção pode anulá-lo e enviar outro. Quem não for identificado não vê nem altera sessão de nenhum paciente.

## Alternativas consideradas

- Código de uso único a cada acesso: É mais seguro, mas pede trocar de aplicativo e digitar números, o que dificulta para este público.
- Informar só o número do celular: Quem souber o número veria e alteraria as sessões de outra pessoa, o que a RF-14 proíbe.
- Senha escolhida pelo paciente: Senha é difícil de criar e lembrar, e cada esquecimento viraria uma ligação para a recepção.

## Consequências

- O paciente entra sem senha e sem digitar nada.
- Quem receber o link encaminhado entra como o paciente, até a recepção anulá-lo.
- As telas do link só podem mostrar sessões e saldo, para compensar a falta de prazo de validade.
- Como o banco só tem o hash, um link perdido não é recuperado. A recepção envia outro.

## Origem

Decisão D-06 da arquitetura.

**RF-01.** Quando o paciente abrir o link de agendamento, o sistema deve mostrar a tela de marcação no navegador do celular, sem pedir a instalação de aplicativo.

> Marina: "É, faz mais sentido. Esquece o aplicativo de loja, então. Vamos de link."

Marina, reunião 2026-01-12-1000 `01:43`

**RF-14.** Quando o paciente abrir o link, o sistema deve identificar quem ele é antes de mostrar ou alterar as sessões dele.

Inferido: nenhuma fala o sustenta, ver as perguntas em aberto dos requisitos.

**RN-01.** A avaliação é marcada só pela recepção, e o paciente só marca sessões pelo link depois dela.

> Marina: "Não, não. A avaliação continua pela recepção. Na avaliação a gente vê o caso, pede o exame, essas coisas. Aí só depois o paciente marca as sessões."

Marina, reunião 2026-01-12-1000 `02:16`

_Gerado pelo Lintel de adrs.yaml._
