# Fase 7: Sistema em operação no servidor da empresa

Estado: não iniciada  
Depende de: 4, 5, 6  
ADRs: [0001](../adr/0001-rodar-uma-unica-aplicacao-em-dois-processos.md), [0003](../adr/0003-guardar-a-agenda-de-consultas-e-o-nsu-no-postgresql.md), [0007](../adr/0007-hospedar-o-sistema-em-um-servidor-linux-na-rede-do-erp.md)

## Objetivo

O fiscal e o almoxarifado usam o sistema no servidor da empresa, e a tela avisa quando algo para.

## Entra

Tasks. Marque `[x]` ao terminar cada uma. As de uma mesma onda podem andar em paralelo.

### Onda 1 (em paralelo)

- [ ] **T-38.** Instalar os dois processos e o PostgreSQL no servidor Linux, como serviços do systemd que reiniciam sozinhos, com acesso das telas por HTTPS.
- [ ] **T-40.** Mostrar avisos na tela para consulta atrasada de um CNPJ, tarefa falhando e certificado perto de vencer.

### Onda 2 (em paralelo)

- [ ] **T-39.** Entregar o certificado A1 e a senha dele, cifrados pelo systemd, só ao processo de segundo plano. (depois de T-38)
- [ ] **T-41.** Criar o backup diário do PostgreSQL copiado para fora do servidor e o alerta de espaço em disco. (depois de T-38)

### Onda 3

- [ ] **T-42.** Escrever o guia de operação, com publicação de versão, troca do certificado, restauração do backup e criação e desativação de contas. (depois de T-39, T-41)

## Fica fora

- Segundo servidor de reserva. Se o servidor parar, o sistema para até ele voltar.
- Emissão de nota de saída e SPED, que ficam fora do projeto.

## Entregáveis

- O sistema rodando no servidor da empresa.
- Guia de operação e um backup restaurado com sucesso.

## Pronto quando

- [ ] Em 24 horas sem falha, cada CNPJ é consultado de hora em hora, com alguns segundos de atraso por rodada. **Verificar:** Deixar o sistema rodar 24 horas e conferir no registro de consultas o intervalo entre elas. Nenhum é menor que uma hora.
- [ ] Um processo encerrado à força volta sozinho. **Verificar:** Encerrar cada processo com kill e conferir com systemctl status que ele está ativo de novo.
- [ ] A aplicação web não consegue ler o certificado. **Verificar:** Tentar ler o certificado com o usuário do serviço web e receber recusa. Conferir também que ele não está no repositório nem no banco.
- [ ] Consulta atrasada, tarefa falhando e certificado perto de vencer aparecem na tela. **Verificar:** Provocar os três casos no ambiente de teste, com um certificado de teste de validade curta, e ver cada aviso.
- [ ] O backup restaura o banco completo. **Verificar:** Restaurar o último backup em outra máquina e comparar a quantidade de notas, o NSU de cada CNPJ e as tarefas pendentes.
- [ ] O sistema não tem função de emitir nota de saída nem de gerar SPED. **Verificar:** Listar as telas, as rotas e os tipos de tarefa e conferir que nenhum faz isso.

## Requisitos

### RF-04

O sistema deve consultar a SEFAZ de hora em hora para cada CNPJ.

**Critérios de aceite**

- Em 24 horas de funcionamento sem falha, o registro de consultas mostra uma consulta por hora para cada um dos dois CNPJs.

### RN-07

O projeto cobre só a entrada de notas; emissão de nota de saída e SPED ficam fora.

**Critérios de aceite**

- O sistema entregue não tem função de emitir nota de saída nem de gerar SPED.

## Notas para o agente

- A ADR 0007 supõe que a empresa oferece um servidor Linux com acesso ao storage e à API do ERP. Peça essa confirmação já na fase 1.
- Passar de homologação para produção envia manifestações reais em nome da empresa. Peça autorização ao cliente antes de ligar.
- Antes de ligar em produção, confirme que nenhum outro sistema consulta os dois CNPJs na distribuição.
- Os requisitos não dizem com quantos dias avisar do certificado, quanto atraso gera aviso nem o limite de disco. Combine os valores com o cliente e deixe-os na configuração.
- O A1 vale um ano e, pelo ITI, deixa de ser usado em março de 2029. O módulo de assinatura da fase 1 permite a troca.

_Gerado pelo Lintel de roadmap.yaml._
