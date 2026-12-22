# 0002. Enviar os registros por uma fila com identificador único criado no celular

Estado: aceita  
Data: 2026-12-22

## Contexto

Os registros feitos sem conexão precisam subir quando o sinal voltar, sem nova digitação, e aparecer uma única vez (RF-05). A resposta do servidor pode se perder no caminho e levar o app a reenviar. O peso depende da coleta, então a ordem de chegada importa. O aviso de rede do navegador não é confiável, e por isso um gatilho de envio só não basta.

## Decisão

Cada registro recebe um UUID, identificador que não se repete, ao ser criado no celular. O app envia a fila na ordem de criação em quatro momentos: ao abrir, ao voltar para a frente, quando o sinal volta e quando o voluntário toca no botão de envio. O servidor grava com chave única no UUID e ignora a repetição (ON CONFLICT, no PostgreSQL). O registro só sai da fila depois da confirmação do servidor. O registro recusado fica na fila com o motivo, à espera de correção. O app mostra em destaque quantos registros faltam enviar.

## Alternativas consideradas

- Motor de sincronização pronto (PowerSync ou ElectricSQL): Acrescenta um serviço para operar, e a validação e a gravação no servidor continuam por nossa conta. O PowerSync ainda exige no aparelho um banco que C-01 proíbe.
- Depender só do envio em segundo plano do navegador (Background Sync): Nenhuma versão do Safari no iPhone oferece esse recurso.

## Consequências

- O app pode reenviar sem risco de duplicar o registro.
- O envio só é garantido com o app aberto. Quem registra e fecha o app precisa abri-lo de novo com sinal.
- Todo tipo de registro feito no celular precisa de UUID e de chave única no banco.
- Um registro recusado exige correção de uma pessoa, e o app precisa mostrar o motivo.

## Origem

Decisão D-02 da arquitetura.

**RF-05.** Quando o sinal de internet voltar, o sistema deve enviar os registros feitos sem conexão.

> Você: "Então o sistema precisa funcionar sem internet no galpão e mandar tudo quando o sinal voltar."

Você, reunião 2026-02-03-1500 `03:44`

**RNF-01.** O sistema deve aceitar, sem conexão com a internet, os registros de peso, validade e descarte feitos no galpão.

> Você: "Então o sistema precisa funcionar sem internet no galpão e mandar tudo quando o sinal voltar."

Você, reunião 2026-02-03-1500 `03:44`

_Gerado pelo Lintel de adrs.yaml._
