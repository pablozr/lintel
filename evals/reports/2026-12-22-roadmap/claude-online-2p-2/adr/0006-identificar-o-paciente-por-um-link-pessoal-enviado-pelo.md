# 0006. Identificar o paciente por um link pessoal enviado pelo WhatsApp

Estado: proposta  
Data: 2026-12-22

## Contexto

O sistema precisa saber quem é o paciente antes de mostrar ou alterar as sessões dele (RF-14). A maioria dos pacientes tem de 60 a 70 anos e pouca prática com o celular. O paciente só marca depois da avaliação e só vê a agenda do fisioterapeuta definido pela recepção (RN-01, RF-03). Esta ADR depende da resposta da PA-10, como o paciente se identifica ao abrir o link. O link pessoal é a resposta suposta pela arquitetura.

## Decisão

Quando a recepção registra a avaliação e define o fisioterapeuta, o paciente recebe pelo WhatsApp um link só dele, com um código aleatório de 128 bits ou mais. O link abre uma página sem dados pessoais, com o botão "Entrar". O toque cria a sessão no navegador. O banco guarda só o hash (resumo irreversível) do código. Depois de entrar, o paciente vê só as próprias sessões e os horários livres do seu fisioterapeuta. A recepção pode cancelar o link e enviar outro.

## Alternativas consideradas

- Digitar só o número do celular ou o CPF: Quem souber o número de outra pessoa veria e cancelaria as sessões dela.
- Código de uso único a cada acesso: É mais seguro, mas acrescenta espera e digitação para um público com pouca prática.
- Usuário e senha: Estudos com idosos relatam esquecimento de senha e dificuldade de login.

## Consequências

- O paciente entra sem senha e sem digitar código.
- A página neutra evita que a prévia do WhatsApp mostre dados ou acione algo.
- Quem recebe o link encaminhado entra como o paciente. Cancelar o link é a proteção.
- O link reutilizável é menos seguro que um de uso único, que a OWASP recomenda em redefinição de senha.
- Paciente sem WhatsApp marca pela recepção.
- Como o banco só tem o hash, um link perdido não pode ser recuperado. A recepção envia outro.

## Origem

Decisão D-06 da arquitetura.

**RF-02.** Quando a recepção registrar a avaliação, o sistema deve gravar o fisioterapeuta que ela definiu para o paciente.

> Marina: "Então, corrigindo: quem define o fisioterapeuta é a recepção, na avaliação. Depois disso, o paciente só escolhe o horário, e só dentro da agenda daquele fisioterapeuta."

Marina, reunião 2026-01-12-1000 `02:52`

**RF-03.** Quando o paciente for marcar uma sessão pelo link, o sistema deve mostrar só os horários livres do fisioterapeuta definido para ele.

> Marina: "Então, corrigindo: quem define o fisioterapeuta é a recepção, na avaliação. Depois disso, o paciente só escolhe o horário, e só dentro da agenda daquele fisioterapeuta."

Marina, reunião 2026-01-12-1000 `02:52`

**RF-14.** Quando o paciente abrir o link, o sistema deve identificar quem ele é antes de mostrar ou alterar as sessões dele.

Inferido: nenhuma fala o sustenta, ver as perguntas em aberto dos requisitos.

**RN-01.** A avaliação é marcada só pela recepção, e o paciente só marca sessões pelo link depois dela.

> Marina: "Não, não. A avaliação continua pela recepção. Na avaliação a gente vê o caso, pede o exame, essas coisas. Aí só depois o paciente marca as sessões."

Marina, reunião 2026-01-12-1000 `02:16`

_Gerado pelo Lintel de adrs.yaml._
