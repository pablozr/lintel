# Fase 6: Bloqueio de horários e abertura do link

Estado: não iniciada  
Depende de: 4, 5  
ADRs: [0001](../adr/0001-construir-uma-aplicacao-web-unica-com-paginas-montadas-no.md), [0002](../adr/0002-impedir-horarios-sobrepostos-com-uma-restricao-de-exclusao.md), [0005](../adr/0005-dar-a-cada-pessoa-da-equipe-uma-conta-e-um-perfil.md), [0008](../adr/0008-hospedar-a-aplicacao-e-o-banco-no-amazon-lightsail-em-sao.md)

## Objetivo

O fisioterapeuta bloqueia férias e compromissos na própria agenda, e a clínica pode abrir o link aos pacientes com backup e alerta testados.

## Entra

Tasks. Marque `[x]` ao terminar cada uma. As de uma mesma onda podem andar em paralelo.

### Onda 1 (em paralelo)

- [ ] **T-35.** Montar a tela em que o fisioterapeuta vê a própria agenda.
- [ ] **T-39.** Configurar um alerta para quando a página da aplicação não responder.
- [ ] **T-40.** Testar a volta à versão anterior da aplicação e escrever o passo a passo.
- [ ] **T-41.** Restaurar o banco para um ponto no tempo, apontar a aplicação para o banco novo e escrever o passo a passo.

### Onda 2 (em paralelo)

- [ ] **T-36.** Permitir que o fisioterapeuta crie e remova bloqueios de horas ou de dias na própria agenda. (depois de T-35)
- [ ] **T-42.** Preparar o ambiente para a abertura, sem dados de exemplo e com o limite de faltas informado pela clínica. (depois de T-41)

### Onda 3 (em paralelo)

- [ ] **T-37.** Recusar o bloqueio sobre sessão marcada e mostrar quais sessões a recepção precisa resolver antes. (depois de T-36)
- [ ] **T-38.** Mostrar os bloqueios na agenda da recepção e tirá-los dos horários do link. (depois de T-36)

## Fica fora

- O fisioterapeuta remarcar pacientes, até a resposta à PA-07.
- Segunda cópia da aplicação, que nenhum requisito pede.

## Entregáveis

- Tela do fisioterapeuta com bloqueio de horários.
- Passo a passo de restauração do banco e de volta à versão anterior, os dois testados.
- Ambiente pronto para receber pacientes.

## Pronto quando

- [ ] Um bloqueio de vários dias tira todos os horários do período do link. **Verificar:** Teste automático que bloqueia uma semana de Carla. Nenhum horário dela aparece no link nesses dias, e os de Bruno continuam iguais.
- [ ] O fisioterapeuta só muda a própria agenda. **Verificar:** Teste automático que, com a conta de Carla, envia um bloqueio para a agenda de Bruno. O servidor recusa.
- [ ] Um bloqueio sobre sessão marcada é recusado até a recepção resolvê-la. **Verificar:** Tentar bloquear um dia com uma sessão às 09:00. A tela recusa e mostra a sessão. Depois que a recepção a cancela, o bloqueio é aceito.
- [ ] O alerta avisa quando a aplicação para. **Verificar:** Parar a aplicação de teste e conferir que o aviso chegou ao destino combinado.
- [ ] O banco restaurado funciona com a aplicação. **Verificar:** Seguir o passo a passo da T-41 e conferir que uma sessão criada antes do ponto escolhido aparece na agenda.
- [ ] O ambiente de abertura não tem pacientes de exemplo e tem o limite de faltas preenchido. **Verificar:** Abrir a lista de pacientes e a configuração do limite. A lista não tem dados de exemplo, e o valor é o que a clínica informou.

## Requisitos

### RF-12

O sistema deve permitir que o fisioterapeuta bloqueie horários da própria agenda.

**Critérios de aceite**

- Dado um fisioterapeuta com férias marcadas, quando ele bloqueia esses dias, então nenhum horário deles é oferecido aos pacientes.
- Dado que Carla está usando o sistema, quando ela bloqueia horários, então só a agenda de Carla muda.

### RF-13

O sistema deve mostrar à recepção a agenda dos quatro fisioterapeutas no mesmo dia, em uma única tela.

**Critérios de aceite**

- Dado um dia escolhido, quando a recepção abre a agenda, então vê os horários dos quatro fisioterapeutas sem trocar de tela.

## Notas para o agente

- Não abra o link sem a resposta à PA-01 (limite de faltas) e à PA-10 (identificação do paciente).
- A recusa do bloqueio sobre sessão marcada é uma suposição (PA-09).
- A base legal para tratar os dados dos pacientes precisa da validação de um advogado antes da abertura.
- Falta combinar quem recebe o alerta de queda.
- Apagar dados do ambiente publicado pede confirmação do responsável e uma cópia do banco antes.

_Gerado pelo Lintel de roadmap.yaml._
