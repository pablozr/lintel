# 0007. Manter login próprio com sessão no PostgreSQL

Estado: aceita  
Data: 2026-12-22

## Contexto

Cada coleta precisa mostrar o nome de quem registrou, o que exige conta individual (RF-03). A coordenação precisa poder bloquear uma conta na hora. A sessão pode vencer enquanto o voluntário está sem sinal, e a fila não pode se perder por isso. Ainda não se sabe quem ajusta a divisão nas férias da Heloísa (PA-02). A arquitetura supõe que qualquer conta com papel de coordenação pode ajustar.

## Decisão

Cada pessoa tem uma conta com senha, guardada com Argon2id. A sessão fica no PostgreSQL, e o navegador recebe um cookie HttpOnly, que o código da página não lê. Há dois papéis, voluntário e coordenação. O papel de coordenação ajusta a divisão. Cada registro da fila guarda quem o criou e só é enviado na sessão dessa pessoa. Se a sessão vence sem sinal, a fila permanece e o app pede o login ao reconectar. A coordenação encerra sessões e redefine senhas.

## Alternativas consideradas

- Provedor de login externo (Auth0, Firebase ou conta Google): Acrescenta um serviço de fora para poucas contas, e não se sabe se todos os voluntários têm conta Google.
- Token JWT guardado no celular: Bloquear uma conta exigiria uma lista de tokens cancelados no servidor, o que anula a vantagem dele.

## Consequências

- Cada registro fica ligado a uma pessoa, e uma conta pode ser bloqueada na hora.
- O primeiro login precisa de internet.
- A sessão precisa durar mais que o prazo sugerido pela OWASP para não expirar no galpão.
- Um celular perdido fica com acesso até a coordenação encerrar a sessão.
- A redefinição de senha depende da coordenação, pois não há e-mail automático.

## Origem

Decisão D-07 da arquitetura.

**RF-03.** O sistema deve identificar, pelo login individual, o voluntário que registrou cada coleta.

> Heloísa: "Usa. E eu quero que cada um tenha o seu login, pra saber quem registrou cada coleta. Já teve confusão disso."

Heloísa, reunião 2026-02-03-1500 `03:14`

**RF-10.** Enquanto a divisão não estiver fechada, o sistema deve permitir que Heloísa ajuste as quantidades sugeridas.

> Você: "A sugestão é proporcional e você ajusta antes de fechar."

Você, reunião 2026-02-03-1500 `05:29`

**RNF-02.** O sistema deve permitir o registro da coleta no celular do próprio voluntário.

> Heloísa: "Usa. E eu quero que cada um tenha o seu login, pra saber quem registrou cada coleta. Já teve confusão disso."

Heloísa, reunião 2026-02-03-1500 `03:14`

_Gerado pelo Lintel de adrs.yaml._
