<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/cover-dark.webp">
  <img alt="Lintel. From meeting to roadmap. You approve each stage." src="docs/assets/cover-light.webp" width="100%">
</picture>

<p align="center">
  <a href="README.md">Português</a> | <strong>English</strong>
</p>

<p align="center">
  <img alt="Status: in development" src="https://img.shields.io/badge/status-in%20development-E2AA52?labelColor=1D1F21">
  <a href="https://github.com/pablozr/lintel/releases/latest"><img alt="Release" src="https://img.shields.io/github/v/release/pablozr/lintel?label=release&amp;labelColor=1D1F21&amp;color=1E6B5D"></a>
  <a href="https://github.com/pablozr/lintel/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/pablozr/lintel/actions/workflows/ci.yml/badge.svg"></a>
  <img alt="Platform: Windows 10 and 11" src="https://img.shields.io/badge/platform-Windows%2010%20%7C%2011-155247?labelColor=1D1F21">
  <a href="LICENSE"><img alt="MIT license" src="https://img.shields.io/badge/license-MIT-1E6B5D.svg?labelColor=1D1F21"></a>
</p>

Lintel is a desktop app for Windows. It records the meeting, transcribes it on your own laptop, and walks the project through stages with AI agents: minutes, requirements, architecture, roadmap and ADRs. Every stage passes a human gate before the next one starts.

> [!WARNING]
> **Work in progress.** The path from meeting to roadmap already works in this repository's code, but it still needs testing with more people and machines. The latest published version (v0.0.4) has no projects or meetings yet: to try it today, [run it from source](docs/guias/primeiros-passos.md#rodar-pelo-código).

> A *lintel* is the beam over a door: it holds up everything above it. The approved meeting holds up the requirements, which hold up the architecture, which holds up the roadmap.

> [!NOTE]
> The project docs (roadmap, ADRs, guides) are written in Brazilian Portuguese.

## Contents

- [The problem](#the-problem)
- [What Lintel does](#what-lintel-does)
- [Principles](#principles)
- [How it works](#how-it-works)
- [Current status](#current-status)
- [Architecture](#architecture)
- [Installation](#installation)
- [Development](#development)
- [Documentation](#documentation)
- [Privacy](#privacy)
- [Contributing](#contributing)
- [Acknowledgements](#acknowledgements)
- [License](#license)

## The problem

A project starts in a meeting. The client explains what they need, someone writes down what they can and, a few weeks later, nobody remembers where that business rule came from.

Existing tools only cover half the way:

- Note-takers (Otter, Fireflies, Granola and others) stop at the minutes and action items. Almost all of them process audio in the cloud.
- Local note-takers (Meetily, OpenWhispr, anarlog) also stop at the summary.
- Spec tools (Kiro, Spec Kit, cc-sdd, BMAD) start from a typed prompt, never from a recorded meeting.

None of them links a requirement back to what was said that led to it. The full analysis is in [docs/pesquisa/mercado.md](docs/pesquisa/mercado.md).

## What Lintel does

A Windows desktop app that takes the project through stages, each with a human gate:

1. **Meeting.** Records the microphone and system audio on separate tracks. Works for online, in-person and hybrid meetings.
2. **Transcription.** Transcribes on the laptop itself with Parakeet and separates speakers, both through sherpa-onnx. Recognizes voices from earlier meetings.
3. **Minutes.** Writes the minutes from the transcript.
4. **Requirements.** Writes requirements and business rules in [EARS](docs/adr/0016-requisitos-ears-e-rastreabilidade.md), with acceptance criteria and their source in the meeting (date, timestamp and speaker). Exports a PDF for sign-off.
5. **Architecture.** An architect agent proposes a diagram, decisions and chokepoints, and debates them with you in the chat.
6. **Roadmap and ADRs.** Produces a phased roadmap and ADRs in the same format as this repository, ready for other developers and coding agents.

Agents run on the login you already have: Claude Code, Codex or OpenCode, by subscription or API key. The app stores no credentials.

## Principles

- **Local first.** Recording, transcription, diarization and the index stay on the laptop. There is no server and no account ([ADR-0001](docs/adr/0001-desktop-electron-sem-servidor.md)).
- **Audio never leaves the laptop.** No cloud transcription service ([ADR-0009](docs/adr/0009-transcricao-local-whisper.md)). Audio is also kept out of git and out of the exported package ([ADR-0018](docs/adr/0018-audio-bruto-fora-do-git.md)).
- **Text goes to the provider you choose.** The transcript, minutes and requirements are sent to Claude, Codex or OpenCode. On consumer plans, the provider may use that data for training unless you turn it off in your account. The app warns you about this before connecting a provider, and it cannot control your account settings ([ADR-0017](docs/adr/0017-aviso-de-dados-aos-provedores.md)).
- **Human gates.** The code defines the order of the stages. Each stage only uses the approved version of the previous one. Changing an approved stage marks the following ones as stale ([ADR-0005](docs/adr/0005-workflow-com-portoes.md)).
- **Traceability.** Each requirement cites the meeting excerpt it came from. Each architecture decision cites the requirements it serves. Each roadmap phase and each ADR cite requirements and decisions. An automated check walks the chain in both directions ([ADR-0016](docs/adr/0016-requisitos-ears-e-rastreabilidade.md)).
- **The folder is the source of truth.** Each project is a git folder with artifacts in markdown, YAML and JSON. Each stage makes a commit and each approval makes a tag ([ADR-0008](docs/adr/0008-pasta-git-fonte-da-verdade.md)).

## How it works

```mermaid
flowchart LR
  rec[Meeting<br/>mic + system] --> tr[Local transcription<br/>Parakeet + sherpa-onnx]
  tr --> ata[Minutes]
  ata --> g1{Approval}
  g1 --> req[EARS requirements<br/>+ PDF]
  req --> g2{Approval}
  g2 --> arq[Architecture<br/>+ diagram]
  arq --> g3{Approval}
  g3 --> rm[Roadmap + ADRs]
  rm -. cites .-> req
  req -. cites what was said .-> tr
```

- Everything left of the minutes runs on the laptop. From the minutes on, text goes to the AI provider you chose.
- Approval happens outside the app. You export the PDF, get the go-ahead through whatever channel you like and mark it approved. The app records who approved it and creates the git tag ([ADR-0011](docs/adr/0011-aprovacao-fora-do-app.md)).
- Each stage only writes to its own folder ([ADR-0020](docs/adr/0020-escopo-de-escrita-por-etapa.md)). Long-running work (transcription, agents) becomes a job with saved state that can resume ([ADR-0021](docs/adr/0021-jobs-com-estado-e-retomada.md)).

The path from audio to a transcript with speakers is covered in detail in the [diarization guide](docs/guias/diarizacao.md).

## Current status

| Phase | Name | Status |
|---|---|---|
| 0 | [Foundation and delivery](docs/roadmap/fase-0-fundacao.md) | done |
| 1 | [Projects and threads](docs/roadmap/fase-1-projetos.md) | done |
| 2 | [AI providers: three adapters and skills](docs/roadmap/fase-2-agentes.md) | in progress |
| 3a | [Local recording and transcription](docs/roadmap/fase-3a-gravacao.md) | in progress |
| UI | [DESIGN.md interface](docs/roadmap/fase-ui-interface.md) | done |
| 3b | [Speakers and voiceprints](docs/roadmap/fase-3b-falantes.md) | in progress |
| 4 | [Minutes, requirements, approval and eval](docs/roadmap/fase-4-requisitos.md) | in progress |
| 5 | [Architect and diagram view](docs/roadmap/fase-5-arquiteto.md) | done |
| 6 | [Project roadmap and ADRs](docs/roadmap/fase-6-roadmap-adrs.md) | done |

For phases in progress, the code is written and manual testing is what remains. The official status of each phase lives in [docs/roadmap/README.md](docs/roadmap/README.md). What comes after the MVP is in the [backlog](docs/roadmap/backlog.md). Mac and Linux are in the backlog.

## Architecture

| Piece | Choice | ADR |
|---|---|---|
| App | Electron, no server | [0001](docs/adr/0001-desktop-electron-sem-servidor.md) |
| Language | Node/TypeScript end to end | [0002](docs/adr/0002-typescript-ponta-a-ponta.md) |
| UI | Angular in the renderer, typed IPC through the preload | [0003](docs/adr/0003-angular-e-ipc-tipado.md) |
| Code | Modules by subject, hexagonal inside, rules checked in CI | [0004](docs/adr/0004-modulos-por-assunto.md) |
| Agents | Claude Agent SDK, Codex SDK and OpenCode SDK behind an `AgentPort` | [0006](docs/adr/0006-agentes-por-assinatura.md), [0022](docs/adr/0022-chave-de-api-como-saida.md) |
| Skills | `SKILL.md` as the single source, portable across the three agents | [0007](docs/adr/0007-skills-portaveis.md) |
| Transcription | Parakeet through sherpa-onnx for the final pass; whisper.cpp for the live draft and speech detection | [0009](docs/adr/0009-transcricao-local-whisper.md), [0026](docs/adr/0026-passada-final-parakeet.md) |
| Speakers | Separate tracks, sherpa-onnx, VAD and voiceprints | [0010](docs/adr/0010-falantes-por-trilhas.md), [0015](docs/adr/0015-pipeline-de-audio-e-impressao-de-voz.md), [0019](docs/adr/0019-preparacao-eco-e-relogio-unico.md) |
| Diagrams | Restricted Mermaid and YAML as data, custom renderer | [0012](docs/adr/0012-diagrama-dados-e-render-proprio.md) |
| Distribution | NSIS installer and auto-update from GitHub Releases | [0013](docs/adr/0013-distribuicao-github-releases.md), [0023](docs/adr/0023-codigo-aberto-mit.md) |
| Quality | Small eval, with the answer key written first | [0014](docs/adr/0014-eval-pequeno-e-confiavel.md) |

Main-process code lives in `src/main/modules/<subject>/{domain,usecases,ports,adapters}`. The initial subjects are `projects`, `meetings`, `workflow` and `artifacts`. The full list of decisions is in [docs/adr/](docs/adr/). The UI design is in [DESIGN.md](DESIGN.md).

## Installation

Download `Lintel-Setup-<version>.exe` from the [latest release](https://github.com/pablozr/lintel/releases/latest) and run it. From then on, the app updates itself. The [getting started guide](docs/guias/primeiros-passos.md) (in Portuguese) goes from installation to your first minutes, using a sample meeting.

To run it you need:

- Windows 10 or 11.
- [Git for Windows](https://gitforwindows.org/). The app uses the system git.
- At least one agent CLI installed and logged in: [Claude Code](https://docs.anthropic.com/en/docs/claude-code), [Codex](https://github.com/openai/codex) or [OpenCode](https://opencode.ai). The home screen shows the commands.

The voice models (about 0.9 GB) are not bundled with the installer: download them from the home screen, or the app does it on the first transcription.

> [!NOTE]
> The installer is not signed ([ADR-0013](docs/adr/0013-distribuicao-github-releases.md)). On first install, Windows shows the SmartScreen warning: click "More info" and then "Run anyway". With Windows 11 Smart App Control turned on, Windows may block the installer or the app without offering that button: see the [workaround](docs/guias/smart-app-control.md).

## Development

You need Node.js 22 or newer.

```sh
npm install          # install dependencies
npm run fetch:whisper  # download whisper.cpp, used in transcription
npm run dev          # open the app in dev mode
npm test             # unit tests (vitest)
npm run typecheck    # type checking
npm run lint         # ESLint
npm run lint:deps    # ADR-0004 dependency rules (dependency-cruiser)
npm run build        # build renderer, main and preload
npm run smoke        # open the built app and check renderer isolation
npm run dist         # build the NSIS installer
```

The agent-stage eval (`npm run eval -- --etapa <name>`) does not run in CI, because it spends subscription quota. See [docs/evals/README.md](docs/evals/README.md).

## Documentation

| Document | What's in it |
|---|---|
| [Roadmap](docs/roadmap/README.md) | Phases, what goes into each one and when it counts as done. |
| [Decisions (ADRs)](docs/adr/) | Every architecture choice, with context and consequences. |
| [DESIGN.md](DESIGN.md) | UI tokens, components and rules. |
| [Getting started](docs/guias/primeiros-passos.md) | From installation to your first minutes (in Portuguese). |
| [Diarization guide](docs/guias/diarizacao.md) | From recorded audio to a transcript with speakers. |
| [Smart App Control](docs/guias/smart-app-control.md) | How to install with Smart App Control turned on. |
| [Eval](docs/evals/README.md) | How the quality of the agent stages is measured. |
| [Market research](docs/pesquisa/mercado.md) | Similar tools and open source references. |
| [CONTRIBUTING.md](CONTRIBUTING.md) | The phase-based workflow and the code rules. |

## Privacy

- Meeting audio stays on the laptop. The WAV files live in the project folder, but the project's `.gitignore` excludes them, and the exported package carries no audio.
- Voiceprints are biometric data. They live in `%APPDATA%/Lintel`, never in the project folder.
- The transcript, minutes and requirements go to the AI provider you connect, under your account's terms. We recommend turning off training on your data in the provider's privacy settings. With an API key, usage is billed per token to your account.
- The app stores no password, token or API key. The agent CLI or an environment variable handles credentials.
- There is no Lintel server. There is no account to create and nowhere your projects get uploaded to.

## Contributing

The project follows a phase-based workflow, and accepted ADRs are binding. Read [CONTRIBUTING.md](CONTRIBUTING.md) before opening a PR. For bugs and ideas, use the [issues](https://github.com/pablozr/lintel/issues).

## Acknowledgements

Lintel builds on open projects and learned from others:

- [whisper.cpp](https://github.com/ggml-org/whisper.cpp): local transcription.
- [sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx): diarization and speaker identification.
- [Silero VAD](https://github.com/snakers4/silero-vad): speech detection before Whisper.
- [OpenWhispr](https://github.com/OpenWhispr/openwhispr): the closest stack (Electron, whisper.cpp, sherpa-onnx) and voiceprints across meetings.
- [Meetily](https://github.com/Zackriya-Solutions/meeting-minutes): capturing microphone and system audio at the same time.
- [Handy](https://github.com/cjpais/Handy): VAD before Whisper and model management.
- [WhisperX](https://github.com/m-bain/whisperX): reference for word-level alignment and speaker assignment.
- [T3 Code](https://github.com/pingdotgg/t3code): threads, switching agents and using the subscriptions people already have.
- [cc-sdd](https://github.com/gotalab/cc-sdd), [Spec Kit](https://github.com/github/spec-kit) and [Kiro](https://kiro.dev): EARS requirements and spec-driven flow.
- [anarlog (formerly Hyprnote)](https://github.com/fastrepl/hyprnote), [Buzz](https://github.com/chidiwilliams/buzz) and [Scriberr](https://github.com/rishikanthc/Scriberr): ideas for capture and for reading transcripts.

Code copied from MIT projects keeps its original license notice ([ADR-0023](docs/adr/0023-codigo-aberto-mit.md)).

## License

[MIT](LICENSE).
