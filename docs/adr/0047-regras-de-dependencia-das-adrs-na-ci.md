# 0047. As regras de dependência das ADRs são dados, e o app gera a conferência que roda na CI do projeto

Estado: aceita
Data: 2026-12-30

Complementa a ADR-0005 e a ADR-0030.

## Contexto
ADR envelhece: o código se afasta da decisão e ninguém nota. Parte das decisões é de dependência ("o domínio não importa o banco") e uma ferramenta comum consegue cobrá-las. O texto das ADRs vem de um agente que leu material de terceiros (ADR-0030), e o que sai daqui roda na CI de outra pessoa.

## Decisão
- Cada ADR do `adr/adrs.yaml` pode ter `regras`, cada uma com `origem`, `proibido` e `motivo`. Sem o campo, a saída é a mesma de antes.
- `origem` é uma pasta relativa à raiz, terminada em `/`. `proibido` é uma pasta no mesmo formato ou o nome de um pacote npm. Não há regex nem curinga. `..`, caminho absoluto, vazio e pastas que se sobrepõem são recusados com a mensagem para o agente.
- A IA propõe e explica. O app gera os arquivos, sem IA e com os mesmos bytes para a mesma entrada. Quem reprova é a ferramenta da CI: o dependency-cruiser lê e resolve os imports, e um script constante aplica as regras sobre o relatório dele, sem IA.
- Só ADR `aceita` é cobrada. `proposta` e `substituida` não entram.
- **Só JavaScript e TypeScript nesta versão.**
- O pacote dos devs ganha, só quando há regra em vigor:
  - `.github/lintel/regras.json`: as regras, como dados.
  - `.github/lintel/dependencias.json`: a configuração do dependency-cruiser, só com opções.
  - `.github/lintel/dependencias-exports.json`: a mesma configuração, resolvendo os pacotes pelo `exports` do `package.json`.
  - `.github/lintel/conferir-dependencias.mjs` e `.github/workflows/lintel-dependencias.yml`: texto constante, sem nada do projeto.
- O workflow só lê o repositório (`contents: read`) e instala o dependency-cruiser 18.9.1 e o TypeScript 6.0.2 numa pasta fora do projeto. Sem o TypeScript ao lado, os `.ts` seriam ignorados e tudo passaria.
- Regra cuja pasta não tem nenhum arquivo JS ou TS **avisa** (anotação no GitHub), sem reprovar. O pacote costuma chegar antes do código, e reprovar deixaria a CI vermelha desde o primeiro dia.
- Cada regra é conferida num ponto só do script:
  - regra de **pasta** casa com o arquivo a que o import chega (o caminho resolvido);
  - regra de **pacote** casa com o nome escrito no import (`@acme/db` e `@acme/db/x`), para onde quer que ele resolva: código de pacote interno, link ou apelido do `tsconfig`. Casa também quando o import chega por outro nome ao pacote, se a pasta dele em `node_modules` tiver o nome proibido.
  - se o nome escrito é o do pacote, mas o import não chega a um pacote (apelido para pasta local, ou não resolvido) e nenhum `package.json` do repositório declara nem tem esse nome, **avisa** em vez de reprovar.
- O que violar reprova, e o que não deu para conferir avisa. A saída é 0 ou 1: uma contagem de 256 viraria 0 no Linux.
- O dependency-cruiser roda duas vezes, com e sem o `exports`. Para cada import vale a resolução com `exports`; a outra, só quando essa não o resolveu. Só com `exports`, a ferramenta deixa de achar o que o `main` achava (`exports` que aponta para um `dist/` não compilado, condição própria, subcaminho fora dele); sem ele, não acha pacote que só declara `exports`.
- Import não resolvido nas duas vezes, saindo de uma pasta com regra e sem violar nenhuma, vira aviso com o nome do import e do arquivo (os 10 primeiros e o total). Não reprova.
- Se a ferramenta não rodar com o `tsconfig.json` da raiz, roda sem ele e avisa que os apelidos de caminho não foram conferidos. Se não rodar nem assim, reprova. Só a falta de relatório leva à repetição: achar violação não leva.
- Import em JSDoc (`import('...')` e `@import`) conta como dependência.
- `fs` e `node:fs` são o mesmo módulo. Nos módulos que só existem com o prefixo (`node:sqlite`, `node:test`, `node:sea`), o prefixo conta: `sqlite` é o pacote npm.
- Arquivos `.vue` e `.svelte` numa pasta de origem não são lidos, e sai um aviso com os nomes.
- O que o script imprime perde `::` e `##[`, os dois formatos de comando do GitHub Actions: nome de arquivo e de import vêm do código do projeto.
- A origem é sempre uma pasta: o dependency-cruiser não lê dentro de `node_modules`, e uma origem que é pacote nunca reprovaria nada.

## Alternativas consideradas
- Regex ou configuração livre escrita pelo agente: a configuração em JavaScript seria código de terceiros rodando na CI.
- Reprovar quando a pasta não existe: quebra o projeto que está começando.
- `eslint-plugin-boundaries` ou `no-restricted-imports`: exigem mexer na configuração do ESLint que o repositório já tem.
- Regras nativas do dependency-cruiser (`forbidden`): casam só o caminho resolvido, e a regra pelo nome de um pacote interno passava em silêncio.
- Script próprio que lê os imports: seria mais um resolvedor para manter, e não uma ferramenta comum.

## Consequências
- Uma violação em ADR aceita quebra o build, com o número, o título e o motivo.
- Maiúscula e minúscula contam: `src/Domain/` não casa com `src/domain/`, e sai o aviso.
- A regra é de import direto. Passar por um terceiro arquivo não é pego.
- Ficam sem cobrança, em silêncio: nome de pacote digitado errado e `require` ou `import()` com o caminho numa variável, e import no formato AMD (`define([...])`).
- Apelido de caminho que não se resolve (por exemplo, `paths` só num `tsconfig` referenciado por outro) escapa da regra de pasta. Fica o aviso de import não resolvido.
- Pacote interno de monorepo: a regra com o nome do pacote não pega quem o importa por outro nome (caminho relativo, como `../../db/src`, ou um apelido como `@dados/*`); a regra de pasta pega. Ela, por sua vez, não pega quando o `exports` leva a um `dist/` compilado, ou quando o import não resolve. Na dúvida, a ADR escreve as duas.
- Apelido do npm (`"banco": "npm:pg@8"`) escapa da regra que proíbe `pg` quando o gerenciador instala na pasta do apelido, como faz o npm; no layout do pnpm, reprova.
- Uma pasta local que se importa pelo mesmo nome de um pacote declarado (`baseUrl`) é tratada como o pacote.
- `package.json` da raiz inválido ou com BOM, e link de pasta em ciclo, impedem a ferramenta de rodar: a CI reprova e a mensagem diz por quê.
- A conferência leva o dobro do tempo.
- O zip não apaga arquivo. Se todas as regras saírem, o pacote novo não traz os arquivos, e os antigos continuam cobrando no repositório até alguém removê-los.
- A qualidade das regras que a IA propõe não foi medida.
