# Fase 7: Relatório mensal do doador em PDF

Estado: não iniciada  
Depende de: 3  
ADRs: [0007](../adr/0007-gerar-o-pdf-do-doador-na-hora-pela-propria-aplicacao.md)

## Objetivo

A coordenação escolhe o mês e o doador e baixa um PDF com o total de quilos doados.

## Entra

Tasks. Marque `[x]` ao terminar cada uma. As de uma mesma onda podem andar em paralelo.

### Onda 1 (em paralelo)

- [ ] **T-42.** Criar a consulta que soma os pesos das coletas de um doador num mês, pela data da coleta.
- [ ] **T-43.** Desenhar o PDF com PDFKit, com o doador, o mês, a tabela de quilos e o total.

### Onda 2

- [ ] **T-44.** Criar a rota que gera e baixa o PDF na hora, só para a coordenação, sem guardar o arquivo. (depois de T-42, T-43)

### Onda 3

- [ ] **T-45.** Montar a tela de escolha de mês e doador, com aviso quando há coletas do período com peso pendente. (depois de T-44)

## Fica fora

- Envio do PDF ao doador. A coordenação baixa e envia por conta própria.
- Geração automática todo mês e arquivo dos PDFs, descartados na ADR 0007.
- Portal do doador e doação em dinheiro, fora do projeto.

## Entregáveis

- Tela de relatórios que baixa um PDF por doador e mês.

## Pronto quando

- [ ] O total do mês soma as doações do doador. **Verificar:** Teste automático com coletas de 50 kg e 70 kg em março. O texto extraído do PDF de março mostra 120 kg.
- [ ] O PDF de um doador não mostra dados de outro. **Verificar:** Teste automático com dois doadores no mesmo mês. O texto do PDF de um não contém o nome nem os quilos do outro.
- [ ] Vale o mês da coleta, não o do peso. **Verificar:** Teste automático com coleta em 31/03 pesada em 01/04. Os quilos entram em março.
- [ ] A tela avisa quando falta peso. **Verificar:** Deixar uma coleta do mês sem peso e escolher o doador e o mês. O aviso aparece. Lançar o peso e conferir que ele some.

## Requisitos

### RF-02

Quando a doação chegar ao galpão e for pesada, o sistema deve registrar o peso de cada categoria.

**Critérios de aceite**

- Dada uma chegada com pão e laticínio, quando o voluntário lança o peso de cada um, então o sistema guarda dois pesos em quilos, um por categoria.
- Dada uma coleta que ainda não foi pesada, quando ela é consultada, então as caixas aparecem e o peso aparece como pendente.

### RF-11

O sistema deve gerar, para cada mês, um relatório em PDF por doador com o total de quilos doados.

**Critérios de aceite**

- Dado um supermercado que doou 50 kg e 70 kg em março, quando o relatório de março é gerado, então o PDF desse supermercado mostra 120 kg.
- O PDF de um doador não mostra os dados de outro doador.

## Notas para o agente

- PA-07 em aberto: supõe-se que cada parceiro é pesado separado. Se a Kombi misturar parceiros antes da balança, o total por doador fica errado.
- Um peso enviado depois muda o relatório do mês. Dois PDFs do mesmo mês podem ter totais diferentes.
- Esta fase não depende das fases 4, 5 e 6 e pode andar em paralelo com elas.

_Gerado pelo Lintel de roadmap.yaml._
