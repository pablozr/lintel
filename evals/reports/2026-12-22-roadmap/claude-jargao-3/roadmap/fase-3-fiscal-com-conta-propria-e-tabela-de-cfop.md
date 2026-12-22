# Fase 3: Fiscal com conta própria e tabela de CFOP

Estado: não iniciada  
Depende de: 2  
ADRs: [0007](../adr/0007-hospedar-a-aplicacao-e-o-banco-em-um-servidor-na-rede-do-erp.md), [0008](../adr/0008-usar-contas-proprias-com-os-papeis-fiscal-e-almoxarifado.md)

## Objetivo

O fiscal entra com a própria conta no servidor da empresa, mantém a tabela de CFOP e vê na fila as notas com CFOP desconhecido.

## Entra

Tasks. Marque `[x]` ao terminar cada uma. As de uma mesma onda podem andar em paralelo.

### Onda 1 (em paralelo)

- [ ] **T-17.** Criar as contas de usuário com senha, entrada e saída, e desativação de conta.
- [ ] **T-19.** Instalar a aplicação e o PostgreSQL no servidor da rede do ERP, com reinício automático e certificado cifrado, legível só pela conta das rotinas.

### Onda 2 (em paralelo)

- [ ] **T-18.** Criar os papéis fiscal e almoxarifado, com a permissão conferida no servidor e o registro de quem fez cada ação e quando. (depois de T-17)
- [ ] **T-20.** Configurar o backup diário do banco com cópia fora do servidor, o alerta de espaço em disco e o aviso de vencimento do certificado. (depois de T-19)

### Onda 3 (em paralelo)

- [ ] **T-21.** Criar a tabela de-para de CFOP e a tela em que só o fiscal inclui e altera linhas. (depois de T-18)
- [ ] **T-23.** Montar a tela da fila do fiscal, com a nota e o motivo de estar parada. (depois de T-18)

### Onda 4

- [ ] **T-22.** Preencher o CFOP de entrada pela tabela quando chegar o XML completo e pôr a nota na fila do fiscal se o CFOP de saída não estiver nela. (depois de T-21)

## Fica fora

- Comparação de NCM e lançamento no ERP, que são a fase 4.
- Registro da entrada física, que é a fase 5. O papel almoxarifado já existe, mas ainda não tem tela própria.
- Ações do fiscal para liberar uma nota da fila, que dependem da PA-06.
- Login corporativo.

## Entregáveis

- O sistema instalado no servidor da empresa, com contas do fiscal e do almoxarifado.
- A tela da tabela de CFOP e a tela da fila do fiscal.

## Pronto quando

- [ ] Com as linhas 5102 para 1102 e 6102 para 2102, as notas recebem os CFOPs de entrada 1102 e 2102. **Verificar:** Teste automático que processa uma nota com cada CFOP de saída e compara o CFOP de entrada.
- [ ] Uma linha alterada pelo fiscal vale para a próxima nota com aquele CFOP de saída. **Verificar:** Na tela, alterar uma linha como fiscal, processar uma nota de teste e ver o valor novo.
- [ ] Uma nota com CFOP de saída fora da tabela aparece na fila do fiscal, sem CFOP de entrada. **Verificar:** Teste automático que processa essa nota e confere a fila e o campo vazio.
- [ ] Uma conta do almoxarifado não consegue alterar a tabela de CFOP, nem chamando a rota direto. **Verificar:** Teste automático que chama a rota com essa conta e espera a recusa, sem mudança na tabela.
- [ ] O backup pode ser restaurado com os NSUs intactos. **Verificar:** Restaurar a cópia externa em um banco vazio e comparar a tabela de agenda com a do momento do backup.
- [ ] O sistema volta sozinho depois de reiniciar o servidor. **Verificar:** Reiniciar o servidor e conferir que a tela abre e que a próxima rodada respeita o horário gravado.

## Requisitos

### RF-11

O sistema deve permitir que o fiscal mantenha a tabela de-para de CFOP.

**Critérios de aceite**

- Dado um usuário do fiscal, quando ele inclui ou altera uma linha da tabela, então a próxima nota com aquele CFOP de saída usa o valor novo.

### RF-12

Se o CFOP de saída da nota não estiver na tabela de-para, então o sistema deve colocar a nota na fila do fiscal.

**Critérios de aceite**

- Dado um CFOP de saída ausente da tabela, quando chega uma nota com ele, então a nota aparece na fila do fiscal, sem CFOP de entrada preenchido.

### RN-05

O CFOP de entrada sai da tabela de-para, a partir do CFOP de saída do fornecedor.

**Critérios de aceite**

- Com a linha 5102 para 1102 na tabela, uma nota com CFOP de saída 5102 recebe CFOP de entrada 1102.
- Com a linha 6102 para 2102 na tabela, uma nota com CFOP de saída 6102 recebe CFOP de entrada 2102.

## Notas para o agente

- Confirme com a empresa que o ERP fica na rede dela e que há um servidor disponível. Se o ERP estiver na nuvem, a instalação vai para a mesma rede dele.
- A PA-06 está aberta. Falta saber o que o fiscal pode fazer com uma nota na fila, inclusive se ela sai de lá quando a tabela é corrigida.
- A PA-08 está aberta. Se um CFOP de saída puder virar mais de um CFOP de entrada, a tabela de-para muda.
- A PA-12 está aberta. Pergunte se a planilha de Luciana é a carga inicial. Sem resposta, o fiscal digita as linhas.
- A arquitetura não diz com quantos dias avisar o vencimento do certificado. Pergunte à empresa e deixe o valor em configuração.
- A fila guarda o motivo de cada nota. A fase 4 acrescenta o motivo de NCM.

_Gerado pelo Lintel de roadmap.yaml._
