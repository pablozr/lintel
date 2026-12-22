# Fase 2: Coordenação cuida de contas, parceiros e cópias do banco

Estado: não iniciada  
Depende de: 1  
ADRs: [0003](../adr/0003-concentrar-telas-e-regras-em-uma-aplicacao-com-um-postgresql.md), [0004](../adr/0004-criar-login-proprio-com-sessao-guardada-no-postgresql.md), [0008](../adr/0008-hospedar-a-aplicacao-e-o-banco-no-render-em-plano-pago.md)

## Objetivo

A coordenação cria contas, corta acessos e mantém os parceiros sem depender do desenvolvedor. Os dados reais passam a ter cópia fora do Render.

## Entra

Tasks. Marque `[x]` ao terminar cada uma. As de uma mesma onda podem andar em paralelo.

### Onda 1 (em paralelo)

- [ ] **T-11.** Montar a tela em que a coordenação cria uma conta por pessoa, com perfil de voluntário ou de coordenação.
- [ ] **T-13.** Montar o cadastro de parceiros, com nome, endereço e dias de coleta, para incluir e editar.
- [ ] **T-15.** Criar a cópia semanal do banco, guardada fora do Render.
- [ ] **T-17.** Configurar os alertas de saúde da aplicação e de espaço em disco, e a volta à versão anterior quando a publicação falhar.

### Onda 2 (em paralelo)

- [ ] **T-12.** Permitir que a coordenação redefina uma senha esquecida, encerre as sessões de uma pessoa e corte o acesso de quem saiu. (depois de T-11)
- [ ] **T-14.** Restringir no servidor as rotas de contas e de cadastro de parceiros ao perfil de coordenação. (depois de T-11, T-13)
- [ ] **T-16.** Escrever o passo a passo de restauração e executá-lo num banco vazio. (depois de T-15)

## Fica fora

- Cadastro das entidades, que é a fase 5.
- Redefinição de senha por e-mail, porque o sistema não envia e-mail.
- Escala de voluntários, adiada na reunião.

## Entregáveis

- Telas de contas e de parceiros no painel da coordenação.
- Cópia semanal em funcionamento e passo a passo de restauração testado.

## Pronto quando

- [ ] Uma conta criada pela coordenação consegue entrar e registrar uma coleta com o próprio nome. **Verificar:** Criar uma conta de voluntário na tela, entrar com ela em outro aparelho e salvar uma coleta. A consulta mostra o nome da conta nova.
- [ ] Quem teve o acesso cortado não usa mais o sistema. **Verificar:** Teste automático que corta o acesso de uma conta com sessão aberta e confere que a próxima requisição e um novo login são recusados.
- [ ] Um voluntário não acessa contas nem altera parceiros. **Verificar:** Teste automático que chama essas rotas com perfil de voluntário e confere a recusa.
- [ ] Um parceiro cadastrado aparece na lista da tela de coleta. **Verificar:** Cadastrar um parceiro no painel, abrir o app com sinal e encontrá-lo na lista. Em modo avião, ele continua na lista.
- [ ] A cópia do banco pode ser restaurada. **Verificar:** Restaurar a última cópia num banco vazio pelo passo a passo e comparar o número de coletas, contas e parceiros com o da origem no momento da cópia.
- [ ] Uma parada da aplicação e a falta de espaço em disco geram alerta, e uma publicação com falha não derruba a versão anterior. **Verificar:** Num ambiente de teste, publicar uma versão que falha na verificação de saúde e conferir que a anterior responde. Provocar cada alerta e conferir que ele chegou.

## Requisitos

### RF-03

O sistema deve identificar, pelo login individual, o voluntário que registrou cada coleta.

**Critérios de aceite**

- Dadas duas coletas registradas por voluntários diferentes, quando Heloísa consulta as coletas, então cada uma mostra o nome de quem registrou.
- Dada uma pessoa que não entrou com o seu login, quando ela tenta registrar uma coleta, então o sistema não permite o registro.

### RF-13

O sistema deve guardar o cadastro dos parceiros com nome, endereço e dias de coleta.

**Critérios de aceite**

- Dado um parceiro cadastrado, quando o voluntário registra uma coleta, então ele escolhe esse parceiro em uma lista.

## Notas para o agente

- A arquitetura não diz onde a cópia semanal fica nem quem cuida dela. É preciso decidir antes da T-15.
- PA-02 em aberto: mais de uma pessoa pode ter o perfil de coordenação, então a resposta não muda o código.
- Cortar o acesso não pode apagar o nome da pessoa das coletas antigas.
- Registros pendentes no celular de quem perdeu o acesso não são enviados. Avisar isso na tela antes de cortar.

_Gerado pelo Lintel de roadmap.yaml._
