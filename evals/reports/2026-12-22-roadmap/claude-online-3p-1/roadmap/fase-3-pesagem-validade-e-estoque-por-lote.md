# Fase 3: Pesagem, validade e estoque por lote

Estado: não iniciada  
Depende de: 2  
ADRs: [0001](../adr/0001-concentrar-todas-as-regras-em-um-servidor-web-unico.md), [0002](../adr/0002-entregar-o-app-do-voluntario-como-pwa-com-dados-no.md), [0003](../adr/0003-identificar-cada-registro-com-um-uuid-e-reenviar-a-fila-ate.md), [0004](../adr/0004-controlar-o-estoque-por-lote-com-historico-de-movimentacoes.md)

## Objetivo

No galpão, mesmo sem sinal, o voluntário pesa o que chegou e anota as validades. O sistema mostra o que vence primeiro.

## Entra

Tasks. Marque `[x]` ao terminar cada uma. As de uma mesma onda podem andar em paralelo.

### Onda 1

- [ ] **T-19.** Criar a migração das tabelas de pesagens, lotes e movimentações. Cada lote guarda parceiro, categoria, validade e quilos.

### Onda 2 (em paralelo)

- [ ] **T-20.** Criar a rota de pesagem, que liga o peso à coleta e cria um lote sem validade com a movimentação de entrada, na mesma transação. (depois de T-19)
- [ ] **T-21.** Criar a rota de separação, que reparte um lote sem validade em um lote por data. Ela recusa quilos acima do saldo do lote. (depois de T-19)
- [ ] **T-25.** Montar a lista de lotes com saldo, ordenada pela validade. Lote sem validade fica no fim, por ordem de chegada. (depois de T-19)

### Onda 3 (em paralelo)

- [ ] **T-22.** Guardar no aparelho uma cópia das coletas a pesar e dos lotes, atualizada quando houver sinal. (depois de T-20)
- [ ] **T-26.** Mostrar na consulta de coletas do painel o peso ou a marca de pendente. (depois de T-20)

### Onda 4 (em paralelo)

- [ ] **T-23.** Montar a tela de pesagem, que usa a fila e funciona sem internet. (depois de T-20, T-22)
- [ ] **T-24.** Montar a tela de separação, com validade e quilos de cada data, que usa a fila e funciona sem internet. (depois de T-21, T-22)

## Fica fora

- Aviso de vencimento e descarte, que são a fase 4.
- Uso da ordem de validade na retirada, que é a fase 6.
- Baixa do estoque, que começa no descarte (fase 4) e continua na retirada (fase 6).

## Entregáveis

- As telas de pesagem e separação funcionando em modo avião.
- A lista do estoque em ordem de validade.

## Pronto quando

- [ ] Cada categoria pesada guarda o seu peso em quilos. **Verificar:** Teste automático que pesa uma coleta de pão e uma de laticínio e confere dois pesos, um por categoria.
- [ ] Coleta sem peso aparece como pendente. **Verificar:** Registrar uma coleta e abrir a consulta no painel. As caixas aparecem, e o peso está como pendente. Depois de pesar, o peso aparece no lugar.
- [ ] Um lote é repartido por validade sem mudar o total de quilos. **Verificar:** Teste automático que reparte 30 kg de laticínio em 20 kg para 20/03 e 10 kg para 25/03 e confere os dois lotes e a soma de 30 kg.
- [ ] O lote que vence primeiro aparece primeiro. **Verificar:** Teste automático com lotes de 25/03, 20/03 e um sem validade. A lista sai com 20/03, 25/03 e o sem validade por último.
- [ ] Peso e validade são aceitos sem internet. **Verificar:** Em modo avião, pesar uma coleta já baixada e separar o lote dela em seguida. Fechar e abrir o app, ligar a internet e conferir o peso e o lote com validade na lista.

## Requisitos

### RF-02

Quando a doação chegar ao galpão e for pesada, o sistema deve registrar o peso de cada categoria.

**Critérios de aceite**

- Dada uma chegada com pão e laticínio, quando o voluntário lança o peso de cada um, então o sistema guarda dois pesos em quilos, um por categoria.
- Dada uma coleta que ainda não foi pesada, quando ela é consultada, então as caixas aparecem e o peso aparece como pendente.

### RF-04

Quando um alimento com etiqueta for separado no galpão, o sistema deve registrar a data de validade dele.

**Critérios de aceite**

- Dado um laticínio com validade 20/03 na etiqueta, quando o voluntário anota a data na separação, então o alimento fica no sistema com validade 20/03.

### RNF-01

O sistema deve aceitar, sem conexão com a internet, os registros de peso, validade e descarte feitos no galpão.

**Critérios de aceite**

- Com o celular em modo avião, o voluntário lança um peso, uma validade e um descarte, e os três registros ficam salvos no aparelho.
- Dado um registro salvo sem internet, quando o aplicativo é fechado e aberto de novo ainda sem sinal, então o registro continua lá.

### RN-02

Na separação, sai primeiro o alimento que vence primeiro.

**Critérios de aceite**

- Dados dois lotes de leite, um com validade 20/03 e outro 25/03, quando a separação é feita, então o sistema indica primeiro o lote de 20/03.

## Notas para o agente

- A ADR 0004 está como proposta. Confirme com o cliente antes de começar: PA-07 (pesar cada parceiro separado), PA-14 (estoque por lote) e PA-15 (separação na chegada).
- Se a resposta da PA-07 for não, não há quilos por doador, e a fase 7 também muda.
- PA-01 em aberto: hortifruti não tem etiqueta. Por ora, ele fica em lote sem validade.
- Sem sinal, a separação pode ser feita antes de a pesagem chegar ao servidor. O celular precisa identificar o lote por um UUID que ele mesmo criou na pesagem.
- Em aberto na arquitetura: a coleta ainda não enviada por um celular não aparece no outro. Quem pesa em outro aparelho não a encontra.
- Guarde o peso original da pesagem separado do saldo do lote. A fase 7 soma o peso original.

_Gerado pelo Lintel de roadmap.yaml._
