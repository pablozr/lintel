# Fase 7: Sistema em uso pelos 22 vendedores

Estado: não iniciada  
Depende de: 6  
ADRs: [0001](../adr/0001-construir-o-app-do-vendedor-como-android-nativo-em-kotlin.md), [0003](../adr/0003-enviar-pedidos-pelo-jobscheduler-com-um-codigo-unico-por.md), [0004](../adr/0004-rodar-um-processo-e-um-postgresql-em-um-so-servidor.md), [0005](../adr/0005-enviar-pedidos-ao-erp-por-uma-fila-no-postgresql.md)

## Objetivo

Os 22 vendedores usam o app com o servidor e o ERP de produção, com backup que se sabe restaurar.

## Entra

Tasks. Marque `[x]` ao terminar cada uma. As de uma mesma onda podem andar em paralelo.

### Onda 1 (em paralelo)

- [ ] **T-41.** Preparar a máquina virtual Linux com o processo e o PostgreSQL, com conexão cifrada entre os aparelhos e o servidor, e escrever o passo a passo da instalação.
- [ ] **T-45.** Gerar a versão final do app e combinar com a TI a instalação, o bloqueio de desinstalação e de limpeza de dados, e a economia de bateria.

### Onda 2 (em paralelo)

- [ ] **T-42.** Configurar o backup contínuo do PostgreSQL para um armazenamento fora da máquina, restaurar uma cópia em outro lugar e escrever o passo a passo. (depois de T-41)
- [ ] **T-43.** Criar os alertas de queda do servidor e de disco, e confirmar no servidor definitivo os alertas da fila e da leitura do ERP. (depois de T-41)
- [ ] **T-44.** Testar 22 envios simultâneos ao servidor definitivo, com conexões cortadas no meio, usando um banco separado e um ERP simulado. (depois de T-41)

### Onda 3

- [ ] **T-46.** Ligar o sistema ao ERP de produção com autorização do Diego, cadastrar vendedores e supervisores e instalar o app nos aparelhos. (depois de T-42, T-43, T-44, T-45)

## Fica fora

- Mais de um servidor ou troca automática em caso de queda, que nenhum requisito pede.
- Loja online e troca do ERP, descartadas na reunião.

## Entregáveis

- Servidor de produção com backup e alertas.
- App instalado nos aparelhos dos 22 vendedores.
- Passo a passo de instalação e de restauração do backup.

## Pronto quando

- [ ] Com 22 envios ao mesmo tempo, todos os pedidos são recebidos, sem perda e sem repetição. **Verificar:** Rodar o teste da T-44 e comparar os códigos enviados com os gravados. As duas listas são iguais, e cada código aparece uma vez.
- [ ] O backup pode ser restaurado. **Verificar:** Seguir o passo a passo em outra máquina e encontrar um pedido gravado depois da última cópia completa.
- [ ] A TI é avisada de uma queda. **Verificar:** Parar o processo do servidor antes da entrada em uso e ver o alerta chegar.
- [ ] A versão final funciona no aparelho da empresa. **Verificar:** No modelo da empresa, abrir o app, concluir um pedido no modo avião, religar a rede e ver o pedido no servidor sem apertar botão.
- [ ] Um pedido real percorre o caminho todo. **Verificar:** Com a TI e o escritório acompanhando, um vendedor faz um pedido real, e o escritório o vê no ERP de produção como "pendente de faturamento".

## Requisitos

### RNF-01

O app deve funcionar no modelo de aparelho Android que a empresa fornece aos vendedores.

**Critérios de aceite**

- No modelo fornecido pela empresa, o app abre, registra um pedido sem internet e o envia quando a conexão volta.

### RNF-02

O sistema deve receber os pedidos dos 22 vendedores enviados ao mesmo tempo.

**Critérios de aceite**

- Com 22 aparelhos enviando pedidos ao mesmo tempo, 100% dos pedidos são recebidos, sem perda e sem repetição.

## Notas para o agente

- O local da hospedagem não foi definido. Supomos uma máquina virtual em nuvem com acesso à API do ERP. Confirme antes da T-41.
- PA-06 em aberto: sem o prazo do pico e a quantidade de pedidos por dia, o teste prova o recebimento, e não o tempo até o ERP.
- PA-01 em aberto: sem resposta, pedidos em conferência ficam parados em produção. Peça a decisão antes da T-46.
- Confirme se os aparelhos são gerenciados pela empresa. Disso dependem a isenção de verificação do Google e o bloqueio de desinstalação.
- A equipe precisa de um responsável por atualizar o servidor. Sem ele, a ADR 0004 aponta o PostgreSQL gerenciado como primeira troca.

_Gerado pelo Lintel de roadmap.yaml._
