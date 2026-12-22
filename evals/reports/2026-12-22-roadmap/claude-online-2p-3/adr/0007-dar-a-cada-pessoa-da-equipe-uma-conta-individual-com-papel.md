# 0007. Dar a cada pessoa da equipe uma conta individual com papel

Estado: aceita  
Data: 2026-12-22

## Contexto

O fisioterapeuta bloqueia horários só da própria agenda (RF-12). A recepção marca na agenda de qualquer um (RF-15), registra guias (RF-10) e define o fisioterapeuta do paciente (RF-02). O sistema precisa saber quem está usando. Há duas suposições até a clínica responder. Só a recepção remarca pacientes (PA-07) e só ela registra o não comparecimento (PA-12). As respostas podem mudar o que cada papel pode fazer, não o uso de conta individual.

## Decisão

Cada pessoa da equipe tem e-mail, senha e um papel, recepção ou fisioterapeuta. O servidor confere o papel em toda ação, e não só na tela. O fisioterapeuta só altera a própria agenda. Só a recepção remarca pacientes e registra o não comparecimento. A senha é guardada como hash Argon2id.

## Alternativas consideradas

- Uma senha única para toda a clínica: O sistema não saberia de quem é a agenda nem quem fez cada mudança.
- Entrar com a conta de um provedor externo: Depende de todos terem conta nesse provedor, o que não foi dito, e soma uma integração para poucas pessoas.

## Consequências

- O sistema sabe quem está usando e de quem é cada agenda.
- Toda ação nova da equipe precisa conferir o papel no servidor.
- A aplicação passa a cuidar de senhas, incluindo troca e recuperação.
- Dar um novo papel a alguém exige mudança no código.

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
