# Fase 2: Link na internet e entregue pelo WhatsApp

Estado: não iniciada  
Depende de: 1  
ADRs: [0001](../adr/0001-construir-uma-aplicacao-so-com-paginas-montadas-no-servidor.md), [0005](../adr/0005-usar-a-api-oficial-do-whatsapp-com-um-numero-proprio-do.md), [0006](../adr/0006-identificar-o-paciente-por-um-link-pessoal.md), [0007](../adr/0007-dar-a-cada-pessoa-da-equipe-uma-conta-individual-com-papel.md), [0008](../adr/0008-hospedar-a-aplicacao-e-o-banco-no-fly-io-em-sao-paulo.md)

## Objetivo

Depois da avaliação, o paciente recebe o link no WhatsApp e o abre no próprio celular, num endereço público com HTTPS.

## Entra

Tasks. Marque `[x]` ao terminar cada uma. As de uma mesma onda podem andar em paralelo.

### Onda 1 (em paralelo)

- [ ] **T-11.** Publicar a aplicação numa máquina sempre ligada do Fly.io e o PostgreSQL gerenciado no plano Basic, ambos em São Paulo e com HTTPS.
- [ ] **T-14.** Preparar o número próprio do sistema na WhatsApp Cloud API e enviar para aprovação da Meta os modelos de mensagem do link e do lembrete.
- [ ] **T-17.** Criar a tela em que a pessoa da equipe troca a própria senha.

### Onda 2 (em paralelo)

- [ ] **T-12.** Configurar o reinício automático, o alerta de página fora do ar, o alerta de espaço em disco do banco e a volta à versão anterior quando uma publicação falha. (depois de T-11)
- [ ] **T-13.** Testar a restauração do backup do banco e registrar o passo a passo no repositório. (depois de T-11)
- [ ] **T-15.** Enviar o link pelo WhatsApp quando a recepção registra a avaliação ou pede um link novo, sem gravar o código no banco. (depois de T-14)

### Onda 3

- [ ] **T-16.** Mostrar à recepção quando o envio do link falhou e permitir gerar e enviar outro. (depois de T-15)

## Fica fora

- Envio do lembrete e resposta do paciente, que são a fase 4. Aqui só o modelo do lembrete vai para aprovação.
- Uso com pacientes reais, que depende das respostas da clínica citadas nas notas das fases.

## Entregáveis

- O sistema num endereço público, com dados de exemplo.
- O link pessoal chegando num celular de teste.
- O passo a passo de restauração do banco, já executado uma vez.

## Pronto quando

- [ ] O link chega no WhatsApp e abre a marcação no celular. **Verificar:** Passo a passo na tela: registrar a avaliação de um paciente com o número de um celular de teste, abrir a mensagem recebida e marcar uma sessão no navegador do celular, sem instalar nada.
- [ ] O código do link não fica legível no banco. **Verificar:** Teste automático que envia um link com a chamada ao WhatsApp simulada e procura o código em todas as tabelas, sem encontrar.
- [ ] Uma falha no envio aparece para a recepção. **Verificar:** Teste automático que simula erro do WhatsApp e confere o aviso na tela e a opção de enviar outro link.
- [ ] Os dados voltam a partir do backup. **Verificar:** Restaurar o banco para um momento anterior a uma marcação de teste e conferir que as sessões daquele momento estão lá.
- [ ] A equipe é avisada quando a página para de responder. **Verificar:** Parar a aplicação publicada e conferir que o alerta chega. Ligar de novo e conferir que a página abre.
- [ ] A troca de senha invalida a senha antiga. **Verificar:** Teste automático que troca a senha e tenta entrar com a antiga, que é recusada, e com a nova, que é aceita.

## Requisitos

### RF-01

Quando o paciente abrir o link de agendamento, o sistema deve mostrar a tela de marcação no navegador do celular, sem pedir a instalação de aplicativo.

**Critérios de aceite**

- Dado um celular sem nenhum aplicativo da clínica, quando o paciente abre o link, então a tela de marcação aparece no navegador.

### RF-14

Quando o paciente abrir o link, o sistema deve identificar quem ele é antes de mostrar ou alterar as sessões dele.

**Critérios de aceite**

- Dada uma pessoa não identificada, quando ela abre o link, então não vê nem altera sessão de nenhum paciente.

### RNF-01

As telas do link devem funcionar no celular.

**Critérios de aceite**

- No navegador de um celular, o paciente marca e cancela uma sessão do começo ao fim, sem precisar de computador.

## Notas para o agente

- A ADR 0008 está como proposta. Confirme com a clínica o orçamento e se há fornecedor obrigatório antes de contratar algo na T-11.
- A ADR 0006 está como proposta e depende da PA-10. Confirme antes da T-15.
- A aprovação dos modelos depende da Meta. Comece a T-14 cedo.
- O modelo do lembrete traz só data, horário e nome da clínica, com os botões Confirmo e Cancelo.
- A clínica precisa registrar que o paciente aceitou receber mensagens. As ADRs não dizem se esse registro fica no sistema. Pergunte antes de enviar a pacientes reais.
- A ADR 0007 pede recuperação de senha, mas não diz como. Pergunte antes de criar contas reais.
- O envio do link não passa pela tabela de mensagens da fase 4, porque ela guardaria o código legível.

_Gerado pelo Lintel de roadmap.yaml._
