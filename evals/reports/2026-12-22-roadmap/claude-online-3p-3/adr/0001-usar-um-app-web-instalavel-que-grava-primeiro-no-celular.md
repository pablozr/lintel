# 0001. Usar um app web instalável que grava primeiro no celular

Estado: aceita  
Data: 2026-12-22

## Contexto

O sinal some no galpão, perto da câmara fria, e o registro não pode se perder (RNF-01). Cada voluntário registra a coleta no próprio celular (RNF-02). Ainda não se sabe se os celulares são Android ou iPhone (PA-13), e o mesmo app atende os dois. A arquitetura supõe que a coleta no parceiro também precisa funcionar sem sinal (PA-12). Se a resposta for não, nada muda, porque ela usa o mesmo caminho dos registros do galpão.

## Decisão

O voluntário usa um app web instalado na Tela de Início (PWA). Coleta, peso, validade e descarte são gravados primeiro no IndexedDB, o armazenamento do navegador, com ou sem sinal. A tela só mostra "salvo" depois que a gravação termina. Antes de gravar, o app confere os campos obrigatórios e mostra o que falta. O app também pede armazenamento persistente ao navegador. O IndexedDB serve só como fila de envio e cópia das listas; os dados centrais ficam no PostgreSQL (C-01).

## Alternativas consideradas

- App nativo publicado nas lojas: Traz contas, taxas e regras de publicação para formulários curtos que o navegador já atende. O Google Play cobra US$ 25 uma vez; a Apple, US$ 99 por ano, com isenção possível para ONG.
- Site comum, que só grava com internet: Não atende RNF-01, pois sem sinal nada seria registrado.

## Consequências

- O voluntário registra sem sinal, e o registro continua no celular depois de fechar e abrir o app.
- Cada voluntário precisa instalar o app na Tela de Início, com internet, antes do primeiro uso no galpão.
- No iPhone, o que foi gravado no Safari não aparece no app instalado.
- No Safari, sem instalar, 7 dias de uso do navegador sem abrir o site podem apagar os registros pendentes.
- Até o envio, o registro existe só naquele celular. Aparelho perdido ou dados do navegador apagados levam os registros juntos.

## Origem

Decisão D-01 da arquitetura.

**RNF-01.** O sistema deve aceitar, sem conexão com a internet, os registros de peso, validade e descarte feitos no galpão.

> Você: "Então o sistema precisa funcionar sem internet no galpão e mandar tudo quando o sinal voltar."

Você, reunião 2026-02-03-1500 `03:44`

**RNF-02.** O sistema deve permitir o registro da coleta no celular do próprio voluntário.

> Heloísa: "Usa. E eu quero que cada um tenha o seu login, pra saber quem registrou cada coleta. Já teve confusão disso."

Heloísa, reunião 2026-02-03-1500 `03:14`

**RF-01.** Quando o voluntário fizer uma coleta, o sistema deve registrar pelo celular o parceiro, a categoria e o número de caixas.

> Você: "Então que tal assim: quem registra é o voluntário, no celular, na hora da coleta. Ele marca o parceiro, a categoria e quantas caixas pegou."

Você, reunião 2026-02-03-1500 `02:35`

**RF-02.** Quando a doação chegar ao galpão e for pesada, o sistema deve registrar o peso de cada categoria.

> Wagner: "Pesa no galpão. Tem uma balança grande aqui. Então o peso só dá pra lançar quando chega e pesa, por categoria."

Wagner, reunião 2026-02-03-1500 `02:54`

**RF-04.** Quando um alimento com etiqueta for separado no galpão, o sistema deve registrar a data de validade dele.

> Wagner: "O que tem etiqueta, tem a data. Aí dá pra anotar a validade quando separa no galpão."

Wagner, reunião 2026-02-03-1500 `03:27`

**RF-07.** Quando um alimento for descartado, o sistema deve registrar o peso e o motivo do descarte.

> Heloísa: "Hoje não, mas eu quero. Quero registrar o descarte, com o peso e o motivo, pra saber quanto a gente perde de verdade."

Heloísa, reunião 2026-02-03-1500 `04:30`

_Gerado pelo Lintel de adrs.yaml._
