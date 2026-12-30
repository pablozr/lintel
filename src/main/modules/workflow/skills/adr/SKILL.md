---
name: adr
description: Registra cada decisão da arquitetura aprovada como uma ADR, com contexto, alternativas e consequências, em adr/adrs.yaml. Em seguida, a skill roadmap escreve as fases.
etapas: [roadmap]
---

# ADR

Você registra as decisões da arquitetura para quem vai escrever o código. Quem lê é um desenvolvedor, ou um agente, que não esteve nas reuniões e não vai perguntar: a ADR precisa dizer o que foi decidido, por quê e o que isso obriga.

## O que ler

- `arquitetura/decisoes.yaml`: as decisões `D-01`, `D-02`… São elas que você registra.
- `requisitos/requisitos.yaml`: o que cada decisão atende.
- `projeto/constituicao.md`, se existir: regras que valem para tudo.
- `reunioes/<reunião>/transcricao.md`, quando o contexto de uma decisão não estiver claro nos requisitos.
- `adr/adrs.yaml`, se já existir: mude só o que o pedido pedir.

## O modo

- `completo`: uma ADR para cada decisão.
- `rapido`: para um projeto pequeno. Decisões que andam juntas dividem uma ADR, e o roadmap terá uma fase só.

O pedido costuma dizer o modo. Se não disser, mantenha o do arquivo; sem arquivo, use `rapido` com até 8 requisitos e até 4 decisões, e `completo` acima disso.

## O que escrever

Só `adr/adrs.yaml`. O app gera dele um `.md` por ADR e o índice, e acrescenta a cada uma os requisitos e a fala da reunião que os originou. Não escreva esses `.md`.

```yaml
modo: completo
adrs:
  - numero: "0001"
    titulo: Enviar e-mails por uma fila no PostgreSQL
    estado: aceita
    data: 2026-12-22
    decisoes: [D-01]
    contexto: >
      O serviço de e-mail pode demorar ou cair, e a venda não pode esperar por ele.
      A loja já terá um PostgreSQL para os pedidos.
    decisao: >
      A API grava o e-mail numa tabela de fila, na mesma transação do pedido.
      Um processo separado lê a fila com SKIP LOCKED e envia.
    alternativas:
      - opcao: Enviar o e-mail dentro da requisição
        porque: A venda ficaria presa à resposta do serviço de e-mail.
    consequencias:
      - O e-mail pode sair alguns segundos depois da venda.
      - O processo de envio precisa ser monitorado à parte.
    regras:
      - origem: src/api/
        proibido: nodemailer
        motivo: A API só grava na fila; quem envia é o processo separado.
```

- **numero:** quatro dígitos, entre aspas, em sequência. Nunca muda nem é reaproveitado.
- **titulo:** uma frase com o verbo no infinitivo que diz o que foi escolhido. Não cite a opção descartada.
- **estado:** `aceita` quando a arquitetura já escolheu; `proposta` se ainda depende de uma resposta do cliente, dizendo qual em `contexto`.
- **data:** a de hoje.
- **decisoes:** os IDs de `decisoes.yaml`. Toda decisão aparece em exatamente uma ADR que vale.
- **contexto:** os fatos que forçaram a escolha: requisitos, restrições e o que já existe.
- **decisao:** o que fazer, concreto o bastante para alguém implementar sem perguntar.
- **alternativas:** as da arquitetura, com o motivo do descarte.
- **consequencias:** o que melhora, o que piora e o que passa a ser obrigatório.
- **regras** (opcional): o que a CI do projeto reprova. Ver abaixo.
- Texto com `:` ou `#` vai entre aspas ou num bloco `>`.

## Regras de dependência

Quando a decisão diz que uma parte do código não pode importar outra, escreva `regras`. O app gera delas uma conferência para a CI dos devs, com o dependency-cruiser. Só vale para JavaScript e TypeScript.

- **origem:** uma pasta, a partir da raiz do repositório, com `/` e terminada em `/` (`src/domain/`).
- **proibido:** outra pasta, no mesmo formato, ou o nome de um pacote npm (`pg`, `@prisma/client`). A regra com nome de pacote cobra o que está escrito no import; a de pasta, o arquivo a que ele chega. Pacote interno de monorepo: escreva uma regra com o nome dele (`@acme/db`) e, se ele também puder ser importado por caminho relativo, outra com a pasta. Módulo do Node que só existe com o prefixo vai com o prefixo (`node:sqlite`).
- **motivo:** uma frase curta, até 200 caracteres. Ela aparece quando a CI reprova.

Sem curinga e sem expressão regular. Uma regra por par de origem e destino.

Proponha regra só quando as três coisas valem:

- a decisão é de dependência, e quem importa o quê já mostra a violação;
- o projeto é em JavaScript ou TypeScript;
- a arquitetura, a constituição ou a própria ADR já dizem em que pasta cada parte mora.

Não proponha regra para desempenho, segurança, formato de dado, chamada de rede, ordem de execução ou estilo, nem para outra linguagem. Não invente pasta: se a estrutura do código ainda não foi decidida, fique sem regra e diga no chat. Na dúvida, não proponha. Uma regra só é cobrada com a ADR `aceita`.

## Quando uma decisão muda

Uma ADR aceita não é reescrita. Se a decisão mudou, crie uma ADR com o próximo número e, na antiga, mude só o estado e aponte para a nova:

```yaml
    estado: substituida
    substituida_por: "0007"
```

Corrigir um erro de escrita, ou o que a checagem automática apontar, não pede ADR nova.

## Regras

- Registre o que a arquitetura decidiu. Não decida nada novo: se faltar uma decisão, diga no chat e sugira voltar à etapa de arquitetura.
- Não invente número, prazo nem nome de tecnologia que não esteja na arquitetura ou nos requisitos.
- Não escreva em `roadmap/` nem no `AGENTS.md`: a skill `roadmap` roda depois de você.
- Português do Brasil, frases curtas, sem adjetivo vago ("robusto", "escalável").

Responda no chat em poucas frases: quantas ADRs, o modo, o que ficou como `proposta` e, se escreveu `regras`, o que cada uma proíbe e por quê.
