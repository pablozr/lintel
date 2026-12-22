# 0001. Usar um app web instalado na tela inicial do celular

Estado: aceita  
Data: 2026-12-22

## Contexto

O voluntário registra a coleta no próprio celular (RF-01, RNF-02). No galpão o sinal some perto da câmara fria, e os registros precisam funcionar sem internet (RNF-01). Suposição para a PA-13: há voluntários com Android e com iPhone, porque ninguém disse quais celulares são usados.

## Decisão

O voluntário usa um app web instalável (PWA), com um só código para Android e iPhone. O app abre do cache do aparelho quando não há sinal. A coordenação usa o mesmo app no navegador. O app é instalado na tela inicial antes do primeiro registro.

## Alternativas consideradas

- App nativo publicado nas lojas: Exige conta paga e regras de publicação da Apple e do Google. Só compensa se o envio tiver de ocorrer com o app fechado, e nenhum requisito pede isso.
- Site comum, sem funcionamento offline: Não abre nem salva sem sinal, e isso fere a RNF-01.

## Consequências

- Um só código atende Android, iPhone e o navegador da coordenação.
- A primeira abertura, a instalação e o login exigem internet.
- No iPhone, a instalação é manual, pelo menu Compartilhar.
- Instalar antes do primeiro registro é obrigatório, porque o Safari pode apagar os dados de sites não instalados após 7 dias sem uso.

## Origem

Decisão D-01 da arquitetura.

**RF-01.** Quando o voluntário fizer uma coleta, o sistema deve registrar pelo celular o parceiro, a categoria e o número de caixas.

> Você: "Então que tal assim: quem registra é o voluntário, no celular, na hora da coleta. Ele marca o parceiro, a categoria e quantas caixas pegou."

Você, reunião 2026-02-03-1500 `02:35`

**RNF-01.** O sistema deve aceitar, sem conexão com a internet, os registros de peso, validade e descarte feitos no galpão.

> Você: "Então o sistema precisa funcionar sem internet no galpão e mandar tudo quando o sinal voltar."

Você, reunião 2026-02-03-1500 `03:44`

**RNF-02.** O sistema deve permitir o registro da coleta no celular do próprio voluntário.

> Heloísa: "Usa. E eu quero que cada um tenha o seu login, pra saber quem registrou cada coleta. Já teve confusão disso."

Heloísa, reunião 2026-02-03-1500 `03:14`

_Gerado pelo Lintel de adrs.yaml._
