# Fase 2: Coleta sem sinal, com envio automático

Estado: não iniciada  
Depende de: 1  
ADRs: [0002](../adr/0002-entregar-o-app-do-voluntario-como-pwa-com-dados-no.md), [0003](../adr/0003-identificar-cada-registro-com-um-uuid-e-reenviar-a-fila-ate.md), [0005](../adr/0005-autenticar-cada-pessoa-com-usuario-e-senha-no-proprio.md), [0008](../adr/0008-hospedar-o-servidor-e-o-postgresql-em-planos-pagos-do-render.md)

## Objetivo

O voluntário registra coletas sem internet, fecha o app e não perde nada. Quando há sinal, tudo é enviado uma única vez.

## Entra

Tasks. Marque `[x]` ao terminar cada uma. As de uma mesma onda podem andar em paralelo.

### Onda 1 (em paralelo)

- [ ] **T-10.** Transformar o app em PWA instalável, com um service worker que guarda as telas e as abre sem rede.
- [ ] **T-11.** Gravar cada registro inteiro em uma chave própria do localStorage, com UUID, autor e momento do registro.
- [ ] **T-12.** Guardar no aparelho uma cópia da lista de parceiros e usá-la na tela de coleta quando não houver rede.
- [ ] **T-17.** Criar a cópia semanal do banco com pg_dump, guardada fora do Render, e escrever o passo a passo da restauração.
- [ ] **T-18.** Ligar um alerta de queda do servidor e escrever como voltar à versão anterior.

### Onda 2 (em paralelo)

- [ ] **T-13.** Enviar a fila em ordem ao abrir o app, ao voltar para ele e quando a conexão retorna. O item só sai da fila depois da confirmação do servidor. (depois de T-11)
- [ ] **T-16.** Mostrar no app como instalar na tela de início, com o passo a passo do iPhone. (depois de T-10)

### Onda 3 (em paralelo)

- [ ] **T-14.** Enviar cada registro só na sessão do seu autor e manter na fila os registros das outras pessoas. (depois de T-13)
- [ ] **T-15.** Mostrar no app quantos registros faltam enviar e, em cada registro recusado, o erro e um meio de corrigir. (depois de T-13)

## Fica fora

- Peso e validade sem internet, que são a fase 3.
- Descarte sem internet, que é a fase 4.
- Envio com o app fechado, descartado na ADR 0003.
- Login sem internet. A primeira abertura e o login precisam de sinal.

## Entregáveis

- O app instalado na tela de início, registrando coletas em modo avião.
- A cópia semanal do banco e a restauração testada.

## Pronto quando

- [ ] Um registro feito sem internet continua no aparelho depois de fechar e abrir o app. **Verificar:** Com o app instalado e o login feito, ligar o modo avião, registrar uma coleta, fechar o app e abrir de novo. O contador mostra 1 registro a enviar.
- [ ] Três registros feitos sem internet são enviados sem digitar nada e aparecem uma vez cada. **Verificar:** Registrar três coletas em modo avião, desligar o modo avião com o app aberto e ver o contador chegar a zero. O painel mostra as três, sem repetição.
- [ ] Perder a resposta do servidor não duplica o registro. **Verificar:** Teste automático em que o servidor grava e a resposta é descartada. O app reenvia, a fila esvazia e a tabela tem uma linha.
- [ ] O registro de uma pessoa não é enviado na sessão de outra. **Verificar:** Teste automático que cria um registro da pessoa A, entra como pessoa B e confere que ele continua na fila. Ao entrar como A, ele é enviado com o nome de A.
- [ ] Um registro recusado não some. **Verificar:** Teste automático em que o servidor recusa um registro. Ele continua no aparelho, e a tela mostra o erro.
- [ ] A cópia do banco pode ser restaurada. **Verificar:** Restaurar a cópia em um PostgreSQL vazio e comparar o número de coletas e de usuários com o do banco original.
- [ ] Uma queda do servidor gera alerta. **Verificar:** Parar o servidor de teste e confirmar que o alerta chega a quem mantém o sistema.

## Requisitos

### RF-01

Quando o voluntário fizer uma coleta, o sistema deve registrar pelo celular o parceiro, a categoria e o número de caixas.

**Critérios de aceite**

- Dado um voluntário no parceiro, quando ele informa parceiro, categoria e número de caixas e salva, então a coleta fica registrada com esses três dados.
- Dado um registro sem parceiro, sem categoria ou sem número de caixas, quando o voluntário tenta salvar, então o sistema não salva e mostra o campo que falta.

### RF-05

Quando o sinal de internet voltar, o sistema deve enviar os registros feitos sem conexão.

**Critérios de aceite**

- Dados três registros feitos sem internet, quando o celular volta a ter sinal, então os três são enviados sem que o voluntário digite nada de novo.
- Depois do envio, cada registro aparece uma única vez no sistema.

### RNF-01

O sistema deve aceitar, sem conexão com a internet, os registros de peso, validade e descarte feitos no galpão.

**Critérios de aceite**

- Com o celular em modo avião, o voluntário lança um peso, uma validade e um descarte, e os três registros ficam salvos no aparelho.
- Dado um registro salvo sem internet, quando o aplicativo é fechado e aberto de novo ainda sem sinal, então o registro continua lá.

## Notas para o agente

- Não coloque dados reais antes de testar a restauração.
- Em aberto na arquitetura: um registro recusado trava os seguintes ou eles seguem? A ordem importa porque a coleta precisa chegar antes do peso dela. Pergunte antes da T-13.
- PA-12 em aberto: a arquitetura supôs que a coleta no parceiro também funciona sem sinal.
- A arquitetura não diz onde guardar a cópia semanal nem quem recebe o alerta. Pergunte antes das T-17 e T-18.
- O aviso de conexão do navegador erra. Só a confirmação do servidor tira um item da fila.
- A fila precisa aceitar outros tipos de registro. As fases 3 e 4 põem nela peso, separação e descarte.
- No iPhone, o Safari comum pode apagar os dados após 7 dias de uso sem visita ao site. Teste com o app na tela de início.

_Gerado pelo Lintel de roadmap.yaml._
