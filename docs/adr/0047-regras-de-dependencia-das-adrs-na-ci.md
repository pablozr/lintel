# 0047. As regras de dependência das ADRs são dados, e o app gera a conferência que roda na CI do projeto

Estado: aceita
Data: 2026-12-30

Complementa a ADR-0005 e a ADR-0030.

## Contexto
ADR envelhece: o código se afasta da decisão e ninguém nota. Parte das decisões é de dependência ("o domínio não importa o banco") e uma ferramenta comum consegue cobrá-las. O texto das ADRs vem de um agente que leu material de terceiros (ADR-0030), e o que sai daqui roda na CI de outra pessoa.

## Decisão
- Cada ADR do `adr/adrs.yaml` pode ter `regras`, cada uma com `origem`, `proibido` e `motivo`. Sem o campo, a saída é a mesma de antes.
- `origem` é uma pasta relativa à raiz, terminada em `/`. `proibido` é uma pasta no mesmo formato ou o nome de um pacote npm. Não há regex nem curinga. `..`, caminho absoluto, vazio e pastas que se sobrepõem são recusados com a mensagem para o agente.
- A IA propõe e explica. O app gera os arquivos, sem IA e com os mesmos bytes para a mesma entrada. Quem reprova é o dependency-cruiser.
- Só ADR `aceita` é cobrada. `proposta` e `substituida` não entram.
- **Só JavaScript e TypeScript nesta versão.**
- O pacote dos devs ganha, só quando há regra em vigor:
  - `.github/lintel/dependencias.json`: a configuração, em JSON, sem código. Os valores são escapados.
  - `.github/lintel/conferir-dependencias.mjs` e `.github/workflows/lintel-dependencias.yml`: texto constante, sem nada do projeto.
- O workflow só lê o repositório (`contents: read`) e instala o dependency-cruiser 18.9.1 e o TypeScript 6.0.2 numa pasta fora do projeto. Sem o TypeScript ao lado, os `.ts` seriam ignorados e tudo passaria.
- Regra cuja pasta não tem nenhum arquivo JS ou TS **avisa** (anotação no GitHub), sem reprovar. O pacote costuma chegar antes do código, e reprovar deixaria a CI vermelha desde o primeiro dia.
- A reprovação sai com 1, decidida pela contagem de erros do relatório. O dependency-cruiser sai com o número de erros, e no Linux 256 viraria 0.
- A origem é sempre uma pasta: o dependency-cruiser não lê dentro de `node_modules`, e uma origem que é pacote nunca reprovaria nada.

## Alternativas consideradas
- Regex ou configuração livre escrita pelo agente: a configuração em JavaScript seria código de terceiros rodando na CI.
- Reprovar quando a pasta não existe: quebra o projeto que está começando.
- `eslint-plugin-boundaries` ou `no-restricted-imports`: exigem mexer na configuração do ESLint que o repositório já tem.
- Script próprio que lê os imports: seria mais um resolvedor para manter, e não uma ferramenta comum.

## Consequências
- Uma violação em ADR aceita quebra o build, com o número, o título e o motivo.
- Maiúscula e minúscula contam: `src/Domain/` não casa com `src/domain/`, e sai o aviso.
- A regra é de import direto. Passar por um terceiro arquivo não é pego.
- Ficam sem cobrança, em silêncio: nome de pacote digitado errado, `require` ou `import` montado em tempo de execução e arquivos `.vue` e `.svelte`.
- Apelido de caminho que não se resolve (por exemplo, `paths` só num `tsconfig` referenciado por outro) escapa da regra de pasta. A conferência avisa de import não resolvido, sem reprovar.
- Pacote interno de monorepo é resolvido para a pasta dele: a regra precisa apontar a pasta, não o nome.
- O zip não apaga arquivo. Se todas as regras saírem, o pacote novo não traz os três arquivos, e os antigos continuam cobrando no repositório até alguém removê-los.
- A qualidade das regras que a IA propõe não foi medida.
