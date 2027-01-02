# ADRs

Uma ADR registra uma decisão que custa caro mudar: o contexto, o que foi decidido, as alternativas e as consequências. Uma ADR aceita não é editada. Se a decisão mudar, escreva uma nova ADR que **substitui** a antiga e marque a antiga como "substituída por NNNN".

| # | Decisão | Estado |
|---|---|---|
| [0001](0001-desktop-electron-sem-servidor.md) | App desktop em Electron, sem servidor | aceita |
| [0002](0002-typescript-ponta-a-ponta.md) | Node/TypeScript ponta a ponta | aceita |
| [0003](0003-angular-e-ipc-tipado.md) | Angular no renderer e IPC tipado via preload | aceita |
| [0004](0004-modulos-por-assunto.md) | Módulos por assunto, hexagonal dentro, regras checadas | aceita |
| [0005](0005-workflow-com-portoes.md) | Workflow com portões humanos, não multiagente livre | aceita |
| [0006](0006-agentes-por-assinatura.md) | Três agentes pelo login de assinatura, via SDKs oficiais | aceita |
| [0007](0007-skills-portaveis.md) | Skills em SKILL.md como fonte única | aceita |
| [0008](0008-pasta-git-fonte-da-verdade.md) | Pasta do projeto com git é a fonte da verdade | aceita |
| [0009](0009-transcricao-local-whisper.md) | Transcrição 100% local com whisper.cpp como sidecar | passada final substituída por 0026; ao vivo, por 0050 |
| [0010](0010-falantes-por-trilhas.md) | Falantes por trilhas separadas e sherpa-onnx | aceita |
| [0011](0011-aprovacao-fora-do-app.md) | Aprovação fora do app: PDF e marcação manual | aceita |
| [0012](0012-diagrama-dados-e-render-proprio.md) | Diagrama como dados (Mermaid restrito e YAML), render próprio | aceita |
| [0013](0013-distribuicao-github-releases.md) | Distribuição e atualização pelo GitHub Releases, sem assinatura | aceita |
| [0014](0014-eval-pequeno-e-confiavel.md) | Eval pequeno com gabarito escrito antes | aceita |
| [0015](0015-pipeline-de-audio-e-impressao-de-voz.md) | Pipeline de áudio com VAD, alinhamento por palavra e impressão de voz (complementa a 0010) | aceita |
| [0016](0016-requisitos-ears-e-rastreabilidade.md) | Requisitos em EARS, com critério de aceite e origem na reunião | aceita |
| [0017](0017-aviso-de-dados-aos-provedores.md) | Aviso de dados ao conectar um provedor de IA (complementa a 0006 e a 0009) | aceita |
| [0018](0018-audio-bruto-fora-do-git.md) | Áudio bruto e impressão de voz ficam fora do git e do pacote | aceita |
| [0019](0019-preparacao-eco-e-relogio-unico.md) | Preparação da reunião, cancelamento de eco e relógio único das trilhas (complementa a 0010 e a 0015) | aceita |
| [0020](0020-escopo-de-escrita-por-etapa.md) | Cada etapa só escreve na sua pasta | aceita |
| [0021](0021-jobs-com-estado-e-retomada.md) | Trabalho longo é um job com estado salvo e retomada | aceita |
| [0022](0022-chave-de-api-como-saida.md) | Chave de API como segundo modo de login, sem o app guardar a chave (complementa a 0006) | aceita |
| [0023](0023-codigo-aberto-mit.md) | Código aberto sob MIT, releases no próprio repositório (complementa a 0013) | aceita |
| [0024](0024-sqlite-embutido-do-node.md) | SQLite embutido do Node (`node:sqlite`) no lugar do better-sqlite3 | aceita |
| [0025](0025-opencode-serve-e-clis-instalados.md) | OpenCode pelo `opencode serve` e os SDKs usando os CLIs instalados (corrige a 0006) | aceita |
| [0026](0026-passada-final-parakeet.md) | Passada final com o Parakeet via sherpa-onnx, num processo isolado (substitui em parte a 0009) | aceita |
| [0027](0027-perfil-da-maquina.md) | Perfil da máquina para dividir a CPU na passada final | aceita |
| [0028](0028-embedding-titanet-e-vozes-por-modelo.md) | Embedding de falante com o TitaNet e vozes guardadas com o seu modelo (escolhe o modelo deixado em aberto pela 0015) | aceita |
| [0029](0029-segunda-passada-da-diarizacao.md) | Segunda passada da diarização com o embedding da fala inteira (complementa a 0015 e a 0028) | aceita |
| [0030](0030-material-do-projeto-e-dado.md) | O material do projeto é dado, e o agente não lê nem manda nada para fora (complementa a 0005 e a 0020) | aceita |
| [0031](0031-copia-e-restauracao.md) | Cópia do projeto em pasta comum e vozes em arquivo cifrado (complementa a 0018) | aceita |
| [0032](0032-prazo-de-guarda-do-audio.md) | O áudio tem prazo por projeto, e o app só apaga com confirmação (complementa a 0018) | aceita |
| [0033](0033-ocultar-dados-pessoais.md) | O agente trabalha numa cópia com os dados pessoais trocados por marcadores (complementa a 0005, a 0017 e a 0020) | aceita |
| [0034](0034-correcao-guardada-a-parte.md) | A correção da transcrição fica à parte e é reaplicada pelo tempo (complementa a 0005 e a 0033) | aceita |
| [0035](0035-vocabulario-do-projeto.md) | O vocabulário do projeto entra na busca do Parakeet (complementa a 0026) | aceita |
| [0036](0036-falas-sem-requisito.md) | Uma skill acha as falas sem requisito, e a pessoa decide cada uma (complementa a 0016) | aceita |
| [0037](0037-mudanca-de-requisito-como-delta.md) | A mudança de requisito vai ao cliente sozinha, e a aprovação vale para o pacote (complementa a 0005, a 0011 e a 0016) | aceita |
| [0038](0038-exportar-fases-para-o-github-issues.md) | O roadmap aprovado vai para o GitHub Issues pelo `gh`, e o marcador na issue evita duplicar (complementa a 0013 e a 0016) | aceita |
| [0039](0039-busca-nas-falas-com-indice-recriavel.md) | A busca nas falas usa um índice FTS5 recriável, acertado com as pastas antes de cada busca | aceita |
| [0041](0041-modelo-do-pdf-na-pasta-do-projeto.md) | O modelo do PDF mora na pasta do projeto e só muda a apresentação (complementa a 0008, a 0011, a 0016, a 0020 e a 0037) | aceita |
| [0042](0042-posicao-das-caixas-fora-do-diagrama.md) | A posição das caixas mora fora do diagrama, em `diagrama/posicoes.json` (complementa a 0012) | aceita |
| [0043](0043-pauta-da-proxima-reuniao-sem-ia.md) | A pauta da próxima reunião sai dos arquivos, sem agente, e fica fora das etapas | aceita |
| [0044](0044-servidor-mcp-local-so-de-leitura.md) | Outros agentes leem os projetos liberados por um servidor MCP local, só de leitura | aceita |
| [0045](0045-avisar-chamada-pelo-uso-do-microfone.md) | O aviso de chamada vem do registro de uso do microfone, desligado de início, e nunca grava sozinho | aceita |
| [0046](0046-decodificar-gravacao-importada.md) | Decodificar a gravação importada com WebCodecs e mediabunny, em pedaços | aceita |
| [0047](0047-regras-de-dependencia-das-adrs-na-ci.md) | As regras de dependência das ADRs são dados, e o app gera a conferência que roda na CI do projeto (complementa a 0005 e a 0030) | aceita |
| [0048](0048-vistas-derivadas-do-diagrama.md) | Sistema grande abre em vistas derivadas do diagrama (complementa a 0012 e a 0042) | aceita |
| [0049](0049-projeto-que-ja-tem-codigo.md) | Projeto que já tem código: cópia filtrada e portão do estado atual | aceita |
| [0050](0050-texto-ao-vivo-com-tinyasr.md) | Texto ao vivo com o TinyASR, com o Whisper de reserva (substitui em parte a 0009 e a 0026) | aceita |
| [0051](0051-prova-de-estresse-dos-requisitos.md) | Uma skill faz a prova de estresse dos requisitos, com lentes escolhidas pelo código (complementa a 0016 e a 0036) | aceita |
| [0052](0052-decisao-em-ordem-neutra.md) | A decisão mostra a pergunta e os dois lados antes da escolha do arquiteto (complementa a 0005 e a 0012) | aceita |
| [0053](0053-o-que-perdi-por-clique.md) | "O que perdi?" manda o texto ao vivo só no clique e não guarda a resposta (complementa a 0017, a 0025, a 0033 e a 0050) | aceita |
| [0054](0054-palpite-privado-na-espera.md) | O palpite de quem decide é privado e vem antes da arquitetura (complementa a 0005, a 0017, a 0033, a 0052 e a 0053) | aceita |
| [0055](0055-respostas-da-prova-de-estresse.md) | Cartões e respostas da prova de estresse ficam fora dos requisitos (complementa a 0036, a 0049 e a 0051) | proposta |

## Modelo

```markdown
# NNNN. Título no imperativo

Estado: proposta | aceita | substituída por NNNN
Data: AAAA-MM-DD

## Contexto
O problema e as forças em jogo. O que torna a decisão necessária.

## Decisão
O que vamos fazer, em frases diretas.

## Alternativas consideradas
- Opção: por que não.

## Consequências
O que fica mais fácil, o que fica mais difícil e os riscos que aceitamos.
```
