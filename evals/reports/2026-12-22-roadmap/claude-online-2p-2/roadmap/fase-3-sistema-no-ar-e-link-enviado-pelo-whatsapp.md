# Fase 3: Sistema no ar e link enviado pelo WhatsApp

Estado: não iniciada  
Depende de: 1  
ADRs: [0004](../adr/0004-trocar-mensagens-com-o-paciente-pela-whatsapp-cloud-api-da.md), [0006](../adr/0006-identificar-o-paciente-por-um-link-pessoal-enviado-pelo.md), [0008](../adr/0008-hospedar-a-aplicacao-os-lembretes-e-o-banco-no-render-em.md)

## Objetivo

O sistema roda num endereço HTTPS, e o paciente recebe o link pessoal pelo WhatsApp quando a recepção registra a avaliação.

## Entra

Tasks. Marque `[x]` ao terminar cada uma. As de uma mesma onda podem andar em paralelo.

### Onda 1 (em paralelo)

- [ ] **T-17.** Publicar a aplicação e o PostgreSQL no Render, em Frankfurt, em planos pagos, com HTTPS, reinício automático e segredos fora do código.
- [ ] **T-20.** Registrar no cadastro que o paciente aceitou receber mensagens e não enviar nada a quem não aceitou.
- [ ] **T-21.** Criar o cliente da WhatsApp Cloud API, com número dedicado, que envia um modelo aprovado e grava o resultado de cada envio.
- [ ] **T-25.** Criar a página de aviso de privacidade, que informa que os dados ficam fora do país.

### Onda 2 (em paralelo)

- [ ] **T-18.** Configurar alerta de queda da aplicação e alerta de disco do banco. (depois de T-17)
- [ ] **T-19.** Testar a restauração do banco a um ponto no tempo e escrever o passo a passo. (depois de T-17)
- [ ] **T-22.** Enviar o link pessoal pelo WhatsApp quando a recepção registra a avaliação. (depois de T-20, T-21)
- [ ] **T-24.** Criar a lista de envios com falha para a recepção ligar ao paciente. (depois de T-21)

### Onda 3

- [ ] **T-23.** Permitir que a recepção cancele o link de um paciente e envie outro. O link antigo e as sessões de navegador abertas com ele param de funcionar. (depois de T-22)

## Fica fora

- Os lembretes e as respostas do paciente, que são a fase 4.
- A abertura a todos os pacientes, que espera as fases 4 a 7 e as respostas da clínica.

## Entregáveis

- Endereço HTTPS com a aplicação, usado com dados de teste até a clínica aceitar a hospedagem.
- Link pessoal chegando a um celular de teste.
- Passo a passo de restauração do banco, já testado.

## Pronto quando

- [ ] O paciente recebe o link no WhatsApp e entra por ele. **Verificar:** Registrar uma avaliação com um número de teste, abrir a mensagem no celular, tocar no link e em Entrar. A tela de marcação aparece.
- [ ] A prévia do link no WhatsApp não mostra dados do paciente nem abre a sessão dele. **Verificar:** Conferir a prévia no celular de teste. Um teste automático abre a página sem tocar em Entrar e confere que nenhuma sessão de navegador foi criada.
- [ ] Um link cancelado não dá mais acesso. **Verificar:** Teste automático que entra pelo link, cancela o link pela recepção e confere que o código antigo e a sessão de navegador já aberta são recusados.
- [ ] Um envio que falhou aparece para a recepção. **Verificar:** Teste automático com a Meta simulada devolvendo erro. O paciente aparece na lista de falhas.
- [ ] O banco pode ser restaurado. **Verificar:** Apagar um registro de teste, restaurar para um momento anterior em outra instância e encontrar o registro.
- [ ] A equipe é avisada quando a aplicação cai. **Verificar:** Parar a aplicação de teste e conferir que o alerta chegou.

## Requisitos

### RF-01

Quando o paciente abrir o link de agendamento, o sistema deve mostrar a tela de marcação no navegador do celular, sem pedir a instalação de aplicativo.

**Critérios de aceite**

- Dado um celular sem nenhum aplicativo da clínica, quando o paciente abre o link, então a tela de marcação aparece no navegador.

### RF-14

Quando o paciente abrir o link, o sistema deve identificar quem ele é antes de mostrar ou alterar as sessões dele.

**Critérios de aceite**

- Dada uma pessoa não identificada, quando ela abre o link, então não vê nem altera sessão de nenhum paciente.

## Notas para o agente

- A ADR 0008 está como proposta. A clínica precisa aceitar os dados fora do Brasil e o custo mensal antes de entrar dado real. Se não aceitar, T-17 a T-19 e T-25 mudam. Vale ouvir um advogado sobre a LGPD.
- A ADR 0004 está como proposta. A clínica precisa aceitar um segundo número e abrir a conta na Meta.
- A ADR 0006 está como proposta e depende da PA-10. Se a resposta mudar, T-22 e T-23 mudam.
- O modelo de mensagem do link precisa da aprovação da Meta antes de T-22 funcionar de verdade. Até lá, use a Meta simulada nos testes.
- O tempo de resposta das telas não foi medido. Meça a partir do Brasil, num celular comum, e leve o resultado à clínica. Não há limite definido nos requisitos.
- A restauração no plano básico alcança só os últimos 3 dias.
- O banco só guarda o hash do código. Para reenviar um link, gere um código novo.

_Gerado pelo Lintel de roadmap.yaml._
