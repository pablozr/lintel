# Fase 5: Faltas e limite de marcação pelo link

Estado: não iniciada  
Depende de: 2  
ADRs: [0003](../adr/0003-calcular-saldo-da-guia-e-faltas-a-partir-das-sessoes.md), [0007](../adr/0007-dar-uma-conta-individual-a-cada-pessoa-da-equipe.md)

## Objetivo

A recepção registra quem não veio, e o paciente que atinge o limite de faltas passa a marcar só pela recepção.

## Entra

Tasks. Marque `[x]` ao terminar cada uma. As de uma mesma onda podem andar em paralelo.

### Onda 1 (em paralelo)

- [ ] **T-33.** Permitir que a recepção registre o não comparecimento numa sessão cujo horário já passou, e que corrija um registro errado.
- [ ] **T-34.** Calcular o total de faltas do paciente pelas sessões, somando não comparecimentos e cancelamentos com menos de 24 horas desde a última liberação.
- [ ] **T-35.** Criar a configuração do limite de faltas, sem valor fixo no código.

### Onda 2 (em paralelo)

- [ ] **T-36.** Recusar na função de marcação o pedido feito pelo link quando o limite foi atingido, com orientação para procurar a recepção. (depois de T-34, T-35)
- [ ] **T-37.** Mostrar as faltas do paciente à recepção e permitir que ela libere de novo a marcação pelo link. (depois de T-34)

## Fica fora

- A cobrança da falta, que a recepção resolve fora do sistema.
- O efeito da falta no saldo do convênio, que é a fase 6.

## Entregáveis

- Registro de não comparecimento, total de faltas e liberação na tela da recepção.

## Pronto quando

- [ ] Registrar o não comparecimento aumenta o total de faltas em 1, e corrigir o registro diminui em 1. **Verificar:** Teste automático que registra e corrige a falta de uma sessão passada. Para uma sessão futura, o registro é recusado.
- [ ] Quem atingiu o limite não marca pelo link, e quem tem uma falta a menos marca. **Verificar:** Teste automático com limite de teste, um paciente no limite e outro com uma falta a menos.
- [ ] A recepção marca para quem atingiu o limite. **Verificar:** Teste automático que marca pela recepção para o paciente recusado no link. A sessão é gravada.
- [ ] Depois da liberação, o paciente volta a marcar pelo link. **Verificar:** Na tela da recepção, liberar o paciente. Em seguida, marcar uma sessão pelo link dele.
- [ ] Registrar falta não gera cobrança. **Verificar:** Registrar uma falta na tela e conferir que nenhum valor, cobrança ou pedido de pagamento aparece.

## Requisitos

### RF-16

O sistema deve permitir que a recepção registre que o paciente não compareceu à sessão.

**Critérios de aceite**

- Dada uma sessão cujo horário já passou, quando a recepção registra que o paciente não veio, então o total de faltas dele aumenta em 1.

### RN-04

Não comparecer à sessão conta como falta.

**Critérios de aceite**

- Dada uma sessão marcada e não cancelada, quando o paciente não vem, então ela é registrada como falta.

### RN-05

O paciente que atingir o limite de faltas só pode marcar sessão pela recepção.

**Critérios de aceite**

- Dado um paciente que atingiu o limite de faltas definido pela clínica, quando ele tenta marcar pelo link, então o sistema recusa e orienta a procurar a recepção.
- Dado um paciente com uma falta a menos que o limite, quando ele marca pelo link, então o sistema aceita.

### RN-09

A cobrança da falta é resolvida pela recepção, fora do sistema.

**Critérios de aceite**

- Quando uma falta é registrada, o sistema não gera cobrança.

## Notas para o agente

- A PA-01 pergunta se o limite é de três ou quatro faltas. A configuração precisa ser preenchida antes de abrir o link aos pacientes.
- A PA-02 pergunta o período da contagem e como o paciente volta a marcar. Até a resposta, as faltas contam desde a última liberação feita pela recepção.
- A PA-12 pergunta quem registra o não comparecimento. Até a resposta, é a recepção.
- A liberação guarda a data. Ela não apaga nem altera as faltas antigas.

_Gerado pelo Lintel de roadmap.yaml._
