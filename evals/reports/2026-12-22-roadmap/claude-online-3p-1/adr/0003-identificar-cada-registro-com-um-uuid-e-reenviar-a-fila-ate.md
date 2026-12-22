# 0003. Identificar cada registro com um UUID e reenviar a fila até a confirmação

Estado: aceita  
Data: 2026-12-22

## Contexto

Os registros feitos sem sinal precisam ser enviados quando a conexão voltar, sem digitar nada de novo, e cada um deve aparecer uma única vez. A resposta do servidor pode se perder depois de o registro ter sido gravado. O aviso de conexão do navegador erra. A ordem importa, porque a coleta precisa chegar antes do peso dela.

## Decisão

O celular gera um UUID, um código único, ao criar cada registro. O app envia a fila em ordem em três momentos: ao abrir, ao voltar para ele e quando a conexão retorna. O PostgreSQL tem chave única nesse código, e o servidor grava com INSERT ON CONFLICT DO NOTHING, que ignora a repetição. O item só sai da fila depois da confirmação do servidor. Um registro repetido também recebe confirmação. Um registro recusado fica no celular com o erro à vista, até alguém corrigir.

## Alternativas consideradas

- Motor de sincronização pronto, como o PowerSync: Exige um serviço a mais e um segundo banco no aparelho, que a C-01 proíbe.
- Descobrir repetição comparando o conteúdo: Duas coletas iguais e verdadeiras virariam uma só.
- Envio pelo Background Sync do navegador: O Safari do iPhone não tem esse recurso.

## Consequências

- O celular pode reenviar quantas vezes precisar sem criar registro duplicado.
- O envio só acontece com o app aberto. O voluntário precisa abri-lo com sinal ao fim do turno.
- O reenvio usa sempre o UUID original. Gerar outro código duplicaria o registro.
- Um registro recusado depende de alguém ver o erro e corrigir.

## Origem

Decisão D-03 da arquitetura.

**RF-05.** Quando o sinal de internet voltar, o sistema deve enviar os registros feitos sem conexão.

> Você: "Então o sistema precisa funcionar sem internet no galpão e mandar tudo quando o sinal voltar."

Você, reunião 2026-02-03-1500 `03:44`

**RNF-01.** O sistema deve aceitar, sem conexão com a internet, os registros de peso, validade e descarte feitos no galpão.

> Você: "Então o sistema precisa funcionar sem internet no galpão e mandar tudo quando o sinal voltar."

Você, reunião 2026-02-03-1500 `03:44`

_Gerado pelo Lintel de adrs.yaml._
