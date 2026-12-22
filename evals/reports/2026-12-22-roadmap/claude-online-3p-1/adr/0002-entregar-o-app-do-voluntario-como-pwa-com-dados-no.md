# 0002. Entregar o app do voluntário como PWA com dados no localStorage

Estado: aceita  
Data: 2026-12-22

## Contexto

O voluntário registra no próprio celular, e o sinal some perto da câmara fria. Peso, validade e descarte precisam ser aceitos sem internet e continuar no aparelho depois de fechar o app. A C-01 permite só o PostgreSQL como banco de dados. Não se sabe quais celulares são usados (PA-13), por isso o app precisa servir para Android e iPhone. Suposição: a coleta no parceiro também funciona sem sinal (PA-12), com o mesmo mecanismo.

## Decisão

O app é uma PWA, um app web que se instala pelo navegador. O voluntário abre um endereço e o põe na tela de início. Um service worker, script que o navegador mantém no aparelho, guarda as telas em cache e as abre sem rede. Cada registro é gravado inteiro em uma chave própria do localStorage. O localStorage também guarda uma cópia dos parceiros, das coletas a pesar e dos lotes, para as telas funcionarem sem sinal. Antes de salvar, o app confere os campos obrigatórios e mostra o que falta.

## Alternativas consideradas

- App nas lojas da Apple e do Google: Exige contas pagas e revisão da Apple, e nenhum requisito pede recurso que só o app de loja tenha.
- Guardar os registros no IndexedDB: É um banco de dados dentro do navegador e conflita com a C-01. Registros curtos não precisam das transações nem do espaço a mais.
- Site comum, sem funcionamento offline: O sinal some perto da câmara fria, e o registro se perderia.

## Consequências

- O mesmo app serve para Android e iPhone, sem passar por loja.
- A primeira abertura e o login precisam de internet.
- No iPhone, instalar na tela de início é obrigatório. No Safari comum, os dados podem ser apagados após 7 dias de uso sem visita ao site.
- Registro ainda não enviado some se o aparelho for perdido ou se os dados do navegador forem apagados.
- O app precisa mostrar quantos registros faltam enviar.
- O localStorage não tem transações, por isso um registro nunca é dividido em mais de uma chave.
- O limite de 5 MiB obriga a guardar só registros curtos em texto.
- O PostgreSQL guarda os dados oficiais. A cópia no celular pode estar desatualizada.

## Origem

Decisão D-02 da arquitetura.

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

**RNF-01.** O sistema deve aceitar, sem conexão com a internet, os registros de peso, validade e descarte feitos no galpão.

> Você: "Então o sistema precisa funcionar sem internet no galpão e mandar tudo quando o sinal voltar."

Você, reunião 2026-02-03-1500 `03:44`

**RNF-02.** O sistema deve permitir o registro da coleta no celular do próprio voluntário.

> Heloísa: "Usa. E eu quero que cada um tenha o seu login, pra saber quem registrou cada coleta. Já teve confusão disso."

Heloísa, reunião 2026-02-03-1500 `03:14`

_Gerado pelo Lintel de adrs.yaml._
