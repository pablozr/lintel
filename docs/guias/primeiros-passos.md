# Primeiros passos: da instalação à primeira ata

Para quem nunca abriu o Lintel. No fim, você terá uma ata gerada a partir de uma reunião de exemplo, sem precisar gravar nada.

> [!IMPORTANT]
> A última versão publicada (v0.0.4) é só a casca do app: ainda não tem projetos nem reuniões. Este guia vale para a próxima. Até lá, [rode pelo código](#rodar-pelo-código).

## O que você precisa

- Windows 10 ou 11.
- Uma assinatura de IA: Claude, ChatGPT ou uma conta que o OpenCode aceite. Chave de API também serve, mas é cobrada por uso.
- Cerca de 1 GB livre para os modelos de voz.

## 1. Instale o Lintel

Baixe o `Lintel-Setup-<versão>.exe` da [última release](https://github.com/pablozr/lintel/releases/latest) e execute. O instalador ainda não é assinado, então o Windows avisa: clique em **Mais informações** e em **Executar assim mesmo**.

Não apareceu esse botão? É o Smart App Control do Windows 11. Veja o [contorno](smart-app-control.md).

## 2. Instale o Git

O Lintel guarda cada projeto numa pasta com git, que é o histórico de versões. Se o Git faltar, uma faixa no alto do app leva ao [Git for Windows](https://gitforwindows.org/). As opções padrão do instalador servem. Ao voltar para o app, a faixa some sozinha.

## 3. Conecte uma IA

O Lintel não tem conta própria nem pede a sua senha: ele usa o programa oficial da IA, já logado. A tela inicial mostra os comandos da IA que você escolher. Rode no PowerShell:

| IA | Instalar | Entrar |
|---|---|---|
| Claude | `winget install -e --id Anthropic.ClaudeCode` | `claude auth login` |
| ChatGPT (Codex) | `winget install -e --id OpenAI.Codex` | `codex login` |
| OpenCode | `winget install -e --id Anomaly.OpenCode` | `opencode auth login` |

Depois de instalar, abra uma **janela nova** do PowerShell para entrar: a antiga ainda não conhece o comando. Ao voltar para o Lintel, ele confere o login sozinho.

## 4. Baixe os modelos de voz

Clique em **Baixar**. São cerca de 0,9 GB, uma vez só, e dá para usar o app enquanto isso. Com eles, a transcrição roda no seu computador e o áudio não sai dele.

A reunião de exemplo já vem transcrita: não precisa esperar o download para o próximo passo.

## 5. Gere a ata do exemplo

1. Clique em **Abrir o exemplo**. O Lintel cria um projeto com uma reunião pronta e abre a etapa Ata.
2. Escolha a sugestão **Gere a ata da última reunião** e envie.
3. No primeiro uso de cada IA, aparece um aviso de dados. O texto da reunião vai para a IA que você conectou; o áudio, não. Em conta pessoal, a IA pode usar o texto para treino: o aviso leva à política de privacidade, para você desligar isso se quiser.
4. A ata aparece no painel ao lado. Leia, peça mudanças pela conversa e aprove quando estiver certa. A etapa Requisitos parte da ata aprovada.

Para usar com uma reunião sua, crie um projeto e grave na etapa Reuniões. Avise os participantes antes de gravar.

## Consultar o projeto de outro agente

Um agente que programa em outro repositório pode ler os requisitos, as decisões e as falas de um projeto. Em "Configurações › Acesso de outros agentes", aceite o aviso, ligue o projeto, copie o comando e cole no PowerShell uma vez. Depois pergunte ao agente, por exemplo, "pelo Lintel, por que escolhemos Pix?": ele responde citando a ADR e o momento da reunião. Ele só lê, e desligar o projeto vale na hora. O que ele consulta vai para o provedor de IA dele. Antes de desinstalar ou se o app não atualizar, feche esse agente.

## Se algo der errado

| O que aparece | O que fazer |
|---|---|
| `winget` não é reconhecido | Instale o "Instalador de Aplicativo" pela Microsoft Store e abra uma janela nova do PowerShell. |
| `claude` ou `codex` não é reconhecido | Abra uma janela nova do PowerShell. |
| A IA continua desconectada | Termine o login no navegador e clique em **Conferir de novo**. |
| O download dos modelos falhou | Confira a internet e o espaço em disco e clique em **Tentar de novo**. |
| Fechei os Primeiros passos sem terminar | O login de cada IA também está nas configurações, e os modelos são baixados na primeira transcrição. |

Não resolveu? Abra uma [issue](https://github.com/pablozr/lintel/issues) com o texto do erro. O repositório é público: não cole transcrição nem dado de cliente.

## Rodar pelo código

Precisa do Git e do Node.js 22 ou mais novo.

```sh
git clone https://github.com/pablozr/lintel.git
cd lintel
npm install
npm run fetch:whisper
npm run dev
```

O app abre na mesma tela inicial. Siga do passo 3.
