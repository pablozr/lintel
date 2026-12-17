# Como contribuir

Obrigado pelo interesse. O Lintel está no começo (ver o [README](README.md)), e o trabalho segue um fluxo por fases. Este guia explica esse fluxo e as regras do código.

## O fluxo

1. Leia [docs/roadmap/README.md](docs/roadmap/README.md) e descubra qual fase está **em andamento**.
2. Leia o arquivo dessa fase. Trabalhe **só** no que está em "Entra". O que está em "Fica fora" não é para fazer, mesmo que pareça fácil.
3. Leia as ADRs que a fase cita. Uma ADR aceita é lei. Se a sua mudança contraria uma, abra uma issue antes: a saída é uma ADR nova que substitui a antiga, nunca contornar a decisão. O modelo está em [docs/adr/README.md](docs/adr/README.md).
4. Ao terminar uma task, marque `[x]` no arquivo da fase. Itens de "Pronto quando" só são marcados com a evidência na mesma linha: o comando e o resultado, ou o que foi visto rodando. Exemplo: `- [x] O CI fica verde num push. (run #12, verde em 2027-01-08)`.
5. Achou algo que falta? Se é necessário para o "Pronto quando", entra como task nova na fase. Se não é, vai para o [backlog](docs/roadmap/backlog.md).

Ideias maiores ou fora da fase atual: abra uma issue para conversar antes do PR.

## Regras do código (ADR-0004)

- O código fica em `src/main/modules/<assunto>/{domain,usecases,ports,adapters}`, com `<assunto>.ipc.ts` e `index.ts`.
- `domain` e `usecases` não importam Electron, SDK de agente, SQLite, `fs` nem `child_process`. Eles só usam `ports`.
- Um módulo só importa outro pelo `index.ts` dele.
- Um caso de uso por arquivo, com nome em verbo e objeto: `start-recording.ts`.
- Adapters só são instanciados em `src/main/app/container.ts`.
- O renderer só fala com o main por `window.api`, tipado em `src/shared/contracts/`.
- Tela nova segue o [DESIGN.md](DESIGN.md). Cor ou tamanho fora dos tokens precisa de motivo.

Nunca entra no repositório: credenciais, `.env`, áudio de reunião nem impressão de voz ([ADR-0018](docs/adr/0018-audio-bruto-fora-do-git.md), [ADR-0023](docs/adr/0023-codigo-aberto-mit.md)). Código copiado de projeto MIT mantém o aviso de licença original. Veja a licença antes de copiar qualquer código ([docs/pesquisa/mercado.md](docs/pesquisa/mercado.md)).

## Antes de abrir o PR

Disponível a partir da fase 0. Todos precisam passar:

```sh
npm run typecheck
npm run lint
npm run lint:deps
npm test
```

O CI roda os mesmos comandos em todo push. Se a mudança só aparece rodando (tela, gravação, integração com um CLI), diga no PR o que você viu funcionando.

Mudou uma `SKILL.md` ou o prompt de uma etapa de agente? Rode o eval dessa etapa (`npm run eval -- --etapa <nome>`) e cole o resumo no PR. Ele não roda no CI porque gasta assinatura ([docs/evals/README.md](docs/evals/README.md)).

## Commits

Commits pequenos, uma mudança por commit, com mensagem em pt-BR no padrão `tipo: descrição`:

| Tipo | Quando |
|---|---|
| `feat` | Recurso novo |
| `fix` | Correção de bug |
| `docs` | Só documentação |
| `test` | Só testes |
| `refactor` | Muda o código sem mudar o comportamento |
| `chore` | Build, CI, dependências e afins |

Exemplos:

```
feat: canal app:version de ponta a ponta
fix: corrige o cabeçalho do WAV depois de queda do app
docs: marca a fase 0 como pronta com as evidências
```

## Licença

Ao contribuir, você concorda que a sua contribuição sai sob a [licença MIT](LICENSE) do projeto.
