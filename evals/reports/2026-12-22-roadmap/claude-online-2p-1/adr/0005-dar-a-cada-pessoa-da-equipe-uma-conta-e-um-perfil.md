# 0005. Dar a cada pessoa da equipe uma conta e um perfil

Estado: aceita  
Data: 2026-12-22

## Contexto

O bloqueio feito por um fisioterapeuta só pode mudar a agenda dele (RF-12), e a recepção marca na agenda de qualquer um (RF-15). O sistema precisa saber quem está usando. A arquitetura supôs que só a recepção remarca (PA-07), marca avaliações e sessões de quem liga (PA-11) e registra faltas (PA-12). A clínica ainda não respondeu a essas três perguntas.

## Decisão

Recepção e fisioterapeutas entram com conta individual e senha de pelo menos 15 caracteres. A senha é guardada com Argon2id. Há dois perfis. O de recepção mexe em todas as agendas, registra avaliações, guias e faltas, marca e remarca. O de fisioterapeuta vê a própria agenda e só pode bloquear horários dela. A aplicação confere o perfil no servidor a cada pedido.

## Alternativas consideradas

- Uma senha única para a clínica: O sistema não saberia de quem é a agenda nem quem fez cada mudança.
- Entrar com uma conta de terceiros, como a do Google: Cria uma dependência de fora, e nada nos requisitos diz que a equipe toda tem essa conta.

## Consequências

- O sistema sabe de quem é a agenda e quem fez cada mudança.
- A senha longa incomoda mais, e não há segundo fator nesta versão.
- Cada conta de fisioterapeuta precisa estar ligada à agenda dele.
- Se a clínica deixar o fisioterapeuta remarcar ou registrar faltas, as permissões do perfil mudam.

## Origem

Decisão D-05 da arquitetura.

**RF-02.** Quando a recepção registrar a avaliação, o sistema deve gravar o fisioterapeuta que ela definiu para o paciente.

> Marina: "Então, corrigindo: quem define o fisioterapeuta é a recepção, na avaliação. Depois disso, o paciente só escolhe o horário, e só dentro da agenda daquele fisioterapeuta."

Marina, reunião 2026-01-12-1000 `02:52`

**RF-10.** O sistema deve permitir que a recepção digite a guia do convênio com o número de sessões autorizadas.

> Marina: "Não, não, isso nem pensar, cada convênio é um sistema diferente. A recepção digita a guia, como já faz hoje."

Marina, reunião 2026-01-12-1000 `05:09`

**RF-12.** O sistema deve permitir que o fisioterapeuta bloqueie horários da própria agenda.

> Marina: "O próprio fisioterapeuta tem que poder bloquear os horários dele. Férias, curso, médico, o que for."

Marina, reunião 2026-01-12-1000 `05:40`

**RF-13.** O sistema deve mostrar à recepção a agenda dos quatro fisioterapeutas no mesmo dia, em uma única tela.

> Marina: "Ah, e a Joana precisa ver a agenda dos quatro no mesmo dia, numa tela só. Hoje ela tem quatro cadernos abertos."

Marina, reunião 2026-01-12-1000 `06:03`

**RF-15.** O sistema deve permitir que a recepção marque horários na agenda de qualquer fisioterapeuta.

Inferido: nenhuma fala o sustenta, ver as perguntas em aberto dos requisitos.

**RF-16.** O sistema deve permitir que a recepção registre que o paciente não compareceu à sessão.

Inferido: nenhuma fala o sustenta, ver as perguntas em aberto dos requisitos.

_Gerado pelo Lintel de adrs.yaml._
