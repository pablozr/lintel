# 0033. O agente trabalha numa cópia com os dados pessoais trocados por marcadores

Estado: aceita
Data: 2026-12-25

Complementa as ADRs 0005, 0017 e 0020.

## Contexto
O texto das reuniões vai ao provedor de IA (ADR-0017), e nele há CPF, telefone, e-mail e nome de cliente. O agente não recebe só o pedido: ele abre os arquivos da pasta do projeto por conta própria (ADR-0005). Trocar os dados apenas no pedido não esconderia nada.

## Decisão
- É uma opção de cada projeto, desligada por padrão. Fica no `projeto.yaml`, em `ocultarDados`, com a lista de nomes. Um valor que o app não entende conta como ligado.
- Ligada, o agente trabalha numa **cópia** do projeto, em `<dados do app>/ocultos/`, com git próprio e sem o histórico nem a identidade do original. Nela, cada dado é um marcador: `CPF_OCULTO_1`, `TELEFONE_OCULTO_1`, `EMAIL_OCULTO_1`, `PESSOA_OCULTA_1`. O pedido passa pela mesma troca.
- O mesmo dado tem sempre o mesmo marcador, para o agente saber que é a mesma pessoa. A letra no fim (`PESSOA_OCULTA_1B`) é outra forma de escrever, como só o primeiro nome.
- Ao terminar, só os arquivos da pasta da etapa voltam ao projeto, com os dados no lugar. A regra de escopo da ADR-0020 vale igual. A conversa na tela também mostra os dados de verdade.
- CPF, telefone e e-mail são achados por regra, sem IA. Nome, só os da lista.
- A tabela de marcadores fica no SQLite do computador, nunca na pasta do projeto.
- Mudar a lista começa outra sessão no provedor e apaga a cópia antiga: as duas já tinham visto o nome.
- Arquivo que não é texto não entra na cópia, e a conversa avisa quais ficaram de fora.

## Alternativas consideradas
- Trocar só no pedido: o agente leria os dados nos arquivos.
- Trocar os dados nos arquivos do projeto: a pessoa perderia os nomes nos próprios documentos.
- Um modelo local que acha nomes sozinho: esconde mais, mas erra sem avisar e pesa no instalador. Dá para acrescentar depois.
- Remover em vez de trocar: a ata não diria mais quem ficou com cada ação.

A ADR-0020 recusou a cópia temporária como meio de limitar a escrita, porque o diff já resolvia. Aqui o problema é a leitura, e o diff não a impede.

## Consequências
- Não é anonimização. Passam: número dito por extenso ou partido entre duas falas, nome fora da lista ou transcrito errado, nome escrito em minúscula e o que o contexto revela ("o dono da padaria da esquina").
- A troca pode esconder demais: um código com o formato de um telefone também vira marcador. O documento final sai certo, porque a troca é desfeita.
- O caminho da cópia contém o nome de usuário do Windows, e o provedor o vê.
- Limitar o que o agente lê fora da pasta depende do provedor. O Claude só lê a pasta (ADR-0030); o Codex poderia ler o original se descobrisse o caminho.
- O que foi enviado antes de ligar a opção continua com o provedor.

## Nota (2027-01-02): em aberto, falta a decisão do dono
A cópia parte dos arquivos versionados. Com a pasta da etapa no `.gitignore`, o agente não via o que já existe nela, e o resultado dele se perdia. O código hoje também leva os documentos ignorados dessa pasta (`.md`, `.yaml`, `.yml`, `.json`, `.mmd`), com marcadores. **Isto não foi aceito ainda:** quem ignora um arquivo pode não querer que ele saia da máquina, e a máscara não cobre senha nem chave. A escolha está num lugar só, `ignoredGoesToAgent`, em `write-scope.ts`. Ela não vale para a execução que descreve o estado atual (ADR-0049): `code-run.ts` manda os arquivos de `atual/` mesmo quando o git os ignora, sem consultar essa função. Já era assim, e a decisão do dono deve cobrir os dois casos.

Trazer o resultado de volta não depende dessa decisão. Como o git não guarda versão desses arquivos, o que a pessoa mudou durante a execução fica, e a execução termina com erro citando o arquivo. Links e junções que o agente criar na cópia são tirados dela e nunca seguidos.

Com uma junção que a própria pessoa pôs no projeto, a regra segue o git, que vê uma junção do Windows como pasta:
- **Em pasta ignorada, o Lintel não entra nela.** Do outro lado nada tem versão. O que está lá não vai ao agente, não é gravado nem apagado, e a execução cita o que não entrou.
- **Se a própria pasta da etapa for a junção, e estiver ignorada**, a execução com cópia nem começa: termina com um erro que diz por quê, e nada é enviado. Também em aberto: a alternativa seria gravar do outro lado, com a mesma conferência dos demais arquivos.
- **Em pasta que o git não ignora, nada mudou:** ele versiona o que está do outro lado, e o Lintel lê e grava como em qualquer pasta.

Um hard link criado pelo agente também não volta. O que a pessoa já tinha continua ligado, porque o Lintel grava no próprio arquivo.
