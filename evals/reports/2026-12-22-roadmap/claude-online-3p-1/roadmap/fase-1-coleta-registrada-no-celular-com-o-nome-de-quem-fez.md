# Fase 1: Coleta registrada no celular, com o nome de quem fez

Estado: próxima  
Depende de: nada  
ADRs: [0001](../adr/0001-concentrar-todas-as-regras-em-um-servidor-web-unico.md), [0003](../adr/0003-identificar-cada-registro-com-um-uuid-e-reenviar-a-fila-ate.md), [0005](../adr/0005-autenticar-cada-pessoa-com-usuario-e-senha-no-proprio.md), [0008](../adr/0008-hospedar-o-servidor-e-o-postgresql-em-planos-pagos-do-render.md)

## Objetivo

O voluntário entra com o seu login no próprio celular e registra uma coleta. Heloísa vê a coleta no painel com o nome dele.

## Entra

Tasks. Marque `[x]` ao terminar cada uma. As de uma mesma onda podem andar em paralelo.

### Onda 1

- [ ] **T-01.** Criar o servidor Node.js e a migração das tabelas de usuários, sessões, parceiros e coletas, com chave única no UUID da coleta.

### Onda 2 (em paralelo)

- [ ] **T-02.** Criar o login e a saída, com senha em hash Argon2id e sessão no PostgreSQL. O cookie é HttpOnly e Secure, e a sessão expira após 30 dias sem uso. (depois de T-01)
- [ ] **T-09.** Publicar o servidor e o PostgreSQL no Render, com HTTPS e migrações aplicadas na publicação. (depois de T-01)

### Onda 3 (em paralelo)

- [ ] **T-03.** Criar um comando que cadastra o primeiro usuário da coordenação, sem senha gravada no código. (depois de T-02)
- [ ] **T-04.** Montar no painel a tela em que Heloísa cria usuários, redefine senhas e cancela sessões. (depois de T-02)
- [ ] **T-05.** Montar no painel o cadastro de parceiros com nome, endereço e dias de coleta. (depois de T-02)
- [ ] **T-06.** Criar a rota que recebe a coleta com UUID, parceiro, categoria, número de caixas e o momento do registro. Ela grava o autor da sessão, recusa campo faltando e usa INSERT ON CONFLICT DO NOTHING. (depois de T-02)

### Onda 4 (em paralelo)

- [ ] **T-07.** Montar a tela de coleta para celular, com lista de parceiros, categoria e caixas. Ela gera o UUID e mostra o campo que falta. (depois de T-05, T-06)
- [ ] **T-08.** Montar no painel a consulta de coletas, com parceiro, categoria, caixas e nome de quem registrou. (depois de T-06)

## Fica fora

- Abrir o app e registrar a coleta sem internet, que são a fase 2.
- Peso da coleta, que é a fase 3.
- Cadastro de entidades, que é a fase 5.
- Portal de doadores e rota da Kombi, descartados na reunião.

## Entregáveis

- Um endereço HTTPS em que o voluntário registra a coleta pelo celular.
- Um painel com usuários, parceiros e coletas.

## Pronto quando

- [ ] Uma coleta é registrada em um celular, do login até salvar, sem usar computador. **Verificar:** Abrir o endereço publicado em um celular, entrar, escolher um parceiro da lista, informar categoria e caixas e salvar. A coleta aparece no painel com os três dados.
- [ ] Cada coleta mostra o nome de quem a registrou. **Verificar:** Teste automático que registra uma coleta com cada um de dois usuários e confere os dois nomes na consulta.
- [ ] Sem login, nenhuma coleta é gravada. **Verificar:** Teste automático que chama a rota de coleta sem sessão, recebe recusa e confere que a tabela continua vazia.
- [ ] Coleta sem parceiro, sem categoria ou sem caixas não é salva. **Verificar:** Teste automático que envia três coletas, cada uma sem um dos campos, e confere que a resposta indica o campo que falta. Na tela, repetir com um campo vazio e ver o aviso.
- [ ] Enviar a mesma coleta duas vezes grava uma só. **Verificar:** Teste automático que envia duas vezes o mesmo UUID, recebe confirmação nas duas e conta uma linha na tabela.
- [ ] Uma sessão cancelada deixa de valer. **Verificar:** Teste automático que cancela a sessão de um usuário e confere que a próxima chamada dele é recusada.

## Requisitos

### RF-01

Quando o voluntário fizer uma coleta, o sistema deve registrar pelo celular o parceiro, a categoria e o número de caixas.

**Critérios de aceite**

- Dado um voluntário no parceiro, quando ele informa parceiro, categoria e número de caixas e salva, então a coleta fica registrada com esses três dados.
- Dado um registro sem parceiro, sem categoria ou sem número de caixas, quando o voluntário tenta salvar, então o sistema não salva e mostra o campo que falta.

### RF-03

O sistema deve identificar, pelo login individual, o voluntário que registrou cada coleta.

**Critérios de aceite**

- Dadas duas coletas registradas por voluntários diferentes, quando Heloísa consulta as coletas, então cada uma mostra o nome de quem registrou.
- Dada uma pessoa que não entrou com o seu login, quando ela tenta registrar uma coleta, então o sistema não permite o registro.

### RF-13

O sistema deve guardar o cadastro dos parceiros com nome, endereço e dias de coleta.

**Critérios de aceite**

- Dado um parceiro cadastrado, quando o voluntário registra uma coleta, então ele escolhe esse parceiro em uma lista.

### RNF-02

O sistema deve permitir o registro da coleta no celular do próprio voluntário.

**Critérios de aceite**

- No celular pessoal de um voluntário, uma coleta é registrada do login até salvar, sem usar computador.

## Notas para o agente

- Antes da T-09, o instituto precisa aprovar o custo do Render. São cerca de US$ 13 por mês, mais o disco do banco, e o orçamento não foi confirmado. Uma pessoa cria a conta e informa o pagamento.
- A arquitetura não define o que um voluntário não pode fazer. Só está decidido que Heloísa cria usuários e redefine senhas. Pergunte antes de criar outras permissões.
- PA-09 em aberto: o endereço e os dias de coleta podem não ser necessários. Só o nome do parceiro é usado para registrar a coleta.
- PA-13 em aberto: não se sabe se os voluntários usam Android ou iPhone. Teste nos dois.
- Heloísa ficou de enviar a lista dos 18 parceiros. Até ela chegar, use dados de exemplo.
- Guarde o momento em que o registro foi feito no celular, separado do momento em que chegou ao servidor. A fase 7 usa isso na pesagem.

_Gerado pelo Lintel de roadmap.yaml._
