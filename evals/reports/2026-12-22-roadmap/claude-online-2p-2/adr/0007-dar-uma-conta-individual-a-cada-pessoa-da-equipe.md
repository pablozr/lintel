# 0007. Dar uma conta individual a cada pessoa da equipe

Estado: aceita  
Data: 2026-12-22

## Contexto

O fisioterapeuta bloqueia horários só da própria agenda (RF-12). A recepção marca na agenda de qualquer fisioterapeuta, digita guias e registra faltas (RF-15, RF-10, RF-16). O sistema precisa saber quem está usando para aplicar essas diferenças. A clínica ainda vai dizer se o fisioterapeuta pode remarcar os pacientes dele (PA-07). A resposta muda uma permissão, não o uso de contas individuais.

## Decisão

Cada pessoa entra com usuário e senha próprios, pelo login do Django, com limite de tentativas. Há dois papéis, recepção e fisioterapeuta, e uma pessoa pode ter os dois. O fisioterapeuta só bloqueia a própria agenda. A recepção marca em todas. Até a resposta da PA-07, só a recepção remarca pacientes.

## Alternativas consideradas

- Uma senha única para toda a clínica: Não distingue as pessoas, e qualquer uma bloquearia a agenda de outra.
- Entrar com conta Google ou Microsoft: Cria dependência de fora sem requisito que a peça, e não se sabe se a equipe tem essas contas.

## Consequências

- O sistema sabe quem é o fisioterapeuta e muda só a agenda dele.
- Alguém da clínica precisa criar contas e trocar senhas esquecidas.
- O limite de tentativas não vem no Django e precisa ser acrescentado.
- As permissões precisam ser conferidas no servidor em cada ação da equipe.

## Origem

Decisão D-07 da arquitetura.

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
