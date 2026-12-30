# Pesquisa de design

Li o código da interface de cada ferramenta em 29 e 30/12/2026 e não executei nenhuma. As licenças vieram do arquivo `LICENSE` de cada repositório, menos a do Zed, que não conferi. O `DESIGN.md` continua sendo a regra; aqui está o que o sustenta ou questiona.

## Conclusões

Onde as ferramentas concordam, com medida:

1. **Diálogo**: 440 a 520px de largura. Só o corpo rola; as ações ficam sempre à vista.
2. **Ações do diálogo**: à direita, Cancelar antes da ação principal, 8px entre elas. O botão diz o que faz ("Apagar 1 áudio", não "OK").
3. **Linha de configuração**: texto à esquerda, controle à direita, divisor de 1px. Cartão, no máximo, um por seção.
4. **Campo e botão** usam a mesma escala de altura (24, 28, 32). Rótulo, campo e erro ficam a 8px um do outro.
5. **Erro** aparece logo abaixo do campo, em 12 ou 13px, com `role="alert"`.
6. **Ação em andamento** bloqueia o segundo clique, e o diálogo continua aberto se ela falhar.
7. **Ação que apaga** nunca recebe o foco inicial.

O Lintel já seguia 2, 3 e 6. O bloco "Diálogo" de `styles.css` aplica 1 e 4.

## O que dá "cara de IA"

Nenhum sinal prova nada sozinho. O que denuncia é a soma de enfeite sem função com estados que faltam.

| Sinal | Critério para conferir |
|---|---|
| Enfeite sem função | Gradiente, brilho, vidro, faixa lateral colorida ou bolinha que não indica estado |
| Caixa em tudo | Cartão dentro de cartão; borda fina com sombra larga no mesmo elemento |
| Hierarquia fraca | Título com menos de 1,25× o texto; tudo com o mesmo peso e o mesmo espaço |
| Peças do navegador esquecidas | Checkbox azul, seletor de cor cinza, seleção e barra de rolagem fora do tema |
| Caractere no lugar de ícone | "↑", "✓" ou emoji onde o resto da tela usa ícone desenhado |
| Estados que faltam | Vazio, erro, carregando, desativado e foco sem desenho próprio |
| Texto de máquina | Frase que repete o título ou explica o óbvio |
| Movimento genérico | `transition: all`; animação acima de 200ms |

Números da WCAG: contraste de 4,5:1 no texto (1.4.3) e 3:1 na borda do controle (1.4.11); alvo de 24px (2.5.8); foco de 2px (2.4.13, nível AAA).

As fontes divergem num ponto: algumas listam a Inter como sinal. É opinião, e num app denso ela continua sendo boa escolha.

Fontes: [Impeccable, antipadrões](https://raw.githubusercontent.com/pbakaus/impeccable/main/crates/live/assets/antipatterns.json), [piso de acabamento](https://raw.githubusercontent.com/pbakaus/impeccable/main/skill/reference/craft-floor.md) e [modo operação](https://raw.githubusercontent.com/pbakaus/impeccable/main/skill/reference/mode-operate.md) (Apache-2.0); [frontend-design da Anthropic](https://github.com/anthropics/skills/blob/main/skills/frontend-design/SKILL.md) (Apache-2.0); [Web Interface Guidelines da Vercel](https://github.com/vercel-labs/web-interface-guidelines) (MIT); [Interfaces, de Rauno Freiberg](https://github.com/raunofreiberg/interfaces) (sem licença, só citar); [atualização visual do Linear](https://linear.app/now/behind-the-latest-design-refresh); [Fountain Institute](https://www.thefountaininstitute.com/blog/signs-vibe-coded-ui); [Spot the slop](https://world.hey.com/kostac/spot-the-slop-a-ui-designer-s-guide-to-fixing-ai-defaults-4c448c9c); [Adam Wathan sobre o índigo](https://x.com/adamwathan/status/1953510802159219096); [arXiv 2607.22928](https://arxiv.org/abs/2607.22928) (só o resumo) e [arXiv 2603.13036](https://arxiv.org/abs/2603.13036); [Refactoring UI, paleta](https://www.refactoringui.com/previews/building-your-color-palette); Nielsen Norman sobre [estado vazio](https://www.nngroup.com/articles/empty-state-interface-design/) e [erro](https://www.nngroup.com/articles/error-message-guidelines/).

## T3 Code

MIT, lido no commit [`a0f0224`](https://github.com/pingdotgg/t3code/tree/a0f0224f053bc1bab4e0479a58e897f01dbd134f/apps/web/src).

| Padrão | Medida | Onde serve no Lintel |
|---|---|---|
| [Diálogo](https://github.com/pingdotgg/t3code/blob/a0f0224f053bc1bab4e0479a58e897f01dbd134f/apps/web/src/components/ui/dialog.tsx#L195-L330) | Até 512px (448 em formulário); cabeçalho com 24px; rodapé fixo com borda e 16×24px | Todos os diálogos |
| [Foco inicial](https://github.com/pingdotgg/t3code/blob/a0f0224f053bc1bab4e0479a58e897f01dbd134f/apps/web/src/components/ui/dialog.tsx#L100-L112) | Nunca na ação que apaga | Prazo do áudio |
| [Botão](https://github.com/pingdotgg/t3code/blob/a0f0224f053bc1bab4e0479a58e897f01dbd134f/apps/web/src/components/ui/button.tsx#L12-L86) e [campo](https://github.com/pingdotgg/t3code/blob/a0f0224f053bc1bab4e0479a58e897f01dbd134f/apps/web/src/components/ui/input.tsx#L22-L66) | 32px os dois; desativado com 64% de opacidade | Desativado de `.input` e `.interruptor` |
| [Linha de configuração](https://github.com/pingdotgg/t3code/blob/a0f0224f053bc1bab4e0479a58e897f01dbd134f/apps/web/src/components/settings/settingsLayout.tsx#L515-L558) | 12×16px, vão de 32px, descrição em 12px com até 672px | Configurações |
| [Linha bloqueada](https://github.com/pingdotgg/t3code/blob/a0f0224f053bc1bab4e0479a58e897f01dbd134f/apps/web/src/components/settings/settingsLayout.tsx#L672-L705) | 50% de opacidade e o motivo escrito | Liberar projeto a outros agentes |
| [Paleta](https://github.com/pingdotgg/t3code/blob/a0f0224f053bc1bab4e0479a58e897f01dbd134f/apps/web/src/components/ui/command.tsx#L61-L64) | 576×420px, teclas no rodapé | Busca (já é assim) |
| [Estado vazio](https://github.com/pingdotgg/t3code/blob/a0f0224f053bc1bab4e0479a58e897f01dbd134f/apps/web/src/components/PageEmptyState.tsx#L20-L34) | Título 14/600 e uma frase | Listas vazias |

Não copiar: vidro e desfoque, grão, brilho no botão principal, gradiente no campo de mensagem e as cores da marca.

## Outras ferramentas

"Código" quer dizer que a licença permite reaproveitar trechos com o aviso de autoria. "Ideia" quer dizer que só o conceito serve: reescreva do zero.

| Ferramenta | Licença | Padrão e medida | Onde serve | Não copiar |
|---|---|---|---|---|
| [Handy](https://github.com/cjpais/Handy/blob/main/src/components/ui/SettingContainer.tsx) ([diálogo](https://github.com/cjpais/Handy/blob/main/src/components/ui/Dialog.tsx), [cápsula](https://github.com/cjpais/Handy/blob/main/src/overlay/RecordingOverlay.css)) | MIT, código | Linha de 48px no mínimo; cápsula de gravação de 40px | Configurações, mini janela | Transição de 460ms |
| [OpenCode](https://github.com/anomalyco/opencode/blob/dev/packages/ui/src/overlays/dialog/dialog.css) ([campo](https://github.com/anomalyco/opencode/blob/dev/packages/ui/src/components/text-field.css)) | MIT, código | Diálogo de 480px, raio 12; 8px entre rótulo, campo e erro | Diálogos | Barra de rolagem escondida |
| [OpenWhispr](https://github.com/OpenWhispr/openwhispr/blob/main/src/components/notes/MeetingRecordingPill.tsx) | MIT, código | Pílula de 36px; desfazer por 10s; falante só aparece quando muda | Mini janela, transcrição | Metadado de 10px, bolhas |
| [Cap](https://github.com/CapSoftware/Cap/blob/main/apps/desktop-gpui/src/transcript/view.rs) | AGPL, ideia | Coluna de 600px, texto 14/22; a rolagem automática pausa quando a pessoa rola | Transcrição ao vivo | |
| [anarlog](https://github.com/fastrepl/anarlog/blob/main/apps/desktop/src/meeting/floating.rs) (antigo Hyprnote) | MIT, código | Janela flutuante de 38px que abre em 360×430 | Mini janela | Texto de 8 a 10px |
| [Zed](https://github.com/zed-industries/zed/blob/main/crates/agent_ui/src/agent_diff.rs) | Não conferida, ideia | Aceitar ou rejeitar por trecho; "restaurar padrão" só se mudou | Diferença entre versões | |
| [Outline](https://github.com/outline/outline/blob/main/app/scenes/Settings/components/SettingRow.tsx) | BSL 1.1, ideia | Linha com 12px e vão de 32px | Configurações | Foco na ação que apaga |
| [Plane](https://github.com/makeplane/plane/blob/preview/apps/web/components/settings/control-item.tsx) | AGPL, ideia | 4px entre título e descrição | Configurações | Ícone de 40px por linha |
| [shadcn/ui](https://github.com/shadcn-ui/ui/blob/main/apps/v4/registry/new-york-v4/ui/field.tsx) | MIT, código | Erro com `role="alert"` abaixo do campo | Formulários | `pointer-events: none` no desativado, que impede explicar o motivo |
| [Radix Themes](https://github.com/radix-ui/themes/blob/main/packages/radix-ui-themes/src/components/text-field.css) | MIT, código | Campo e botão usam os mesmos tokens de altura | Tokens | |
| [Zulip](https://github.com/zulip/zulip/blob/main/web/templates/dialog_widget.hbs) ([estilo](https://github.com/zulip/zulip/blob/main/web/styles/modal.css)) | Apache-2.0, código | Um só esqueleto para todos os diálogos; entra em 120ms e sai em 75ms | Bloco "Diálogo" | Brilho no foco |
| [Cal.diy](https://github.com/calcom/cal.diy/blob/main/packages/ui/components/empty-screen/EmptyScreen.tsx) | MIT, código | Vazio com texto de até 420px e um botão | Listas vazias | Respiro de 80px |
| [Dub](https://github.com/dubinc/dub.link/blob/main/apps/web/ui/modals/confirm-modal.tsx) | AGPL, ideia | Só fecha se a ação der certo | Confirmações | |
| [Excalidraw](https://github.com/excalidraw/excalidraw/blob/master/packages/excalidraw/components/ConfirmDialog.tsx) | MIT, código | Ao fechar, o foco volta ao editor | Diálogos | Mola de 380ms |
| [Huly](https://github.com/hcengineering/platform/blob/develop/packages/presentation/src/components/MessageBox.svelte) | EPL-2.0, ideia | 480px; ação perigosa sem foco inicial | Confirmações | |
| [Meetily](https://github.com/Zackriya-Solutions/meetily/blob/main/frontend/src/components/VirtualizedTranscriptView.tsx) | MIT, código | Coluna de hora com 50px; estado é ponto mais texto | Transcrição | |
| [tldraw](https://github.com/tldraw/tldraw/blob/main/packages/tldraw/src/lib/ui.css) | Própria, ideia | Paleta de altura fixa, que não pula ao filtrar | Busca | |
| [AFFiNE](https://github.com/toeverything/AFFiNE/blob/canary/packages/frontend/component/src/components/setting-components/share.css.ts) | MIT fora do backend, código | 24px entre seções | Configurações | Véu branco no desativado |
| [Jan](https://github.com/janhq/jan/blob/main/web-app/src/containers/dialogs/DeleteThreadDialog.tsx) | Apache-2.0, código | Rótulo acessível com o nome do item ("Apagar a voz de Ana") | Listas (já é assim) | |
| [Actual Budget](https://github.com/actualbudget/actual/blob/master/packages/component-library/src/FormError.tsx) | MIT, código | Erro em 13px, um só componente | Formulários | |

Nada foi copiado para o Lintel: os padrões foram reescritos com os tokens do `DESIGN.md`.

## O que faz um app parecer bem acabado

Segunda rodada, sobre a sensação de uso. Só ideias: nenhuma marca, ícone ou tela foi copiada.

| Referência | O que causa a sensação | O que o Lintel aproveitou |
|---|---|---|
| [Linear](https://linear.app/now/behind-the-latest-design-refresh.md) | A navegação recua para o trabalho aparecer: menos ícones, sem fundo colorido, divisórias poucas e suaves, cinza mais quente | Barra de projetos: o nome vem primeiro e a etapa fica em texto fraco |
| [Raycast](https://www.raycast.com/blog/a-fresh-look-and-feel.md) | Campo de busca maior, ícone no começo da linha para achar com os olhos, ações sempre no mesmo lugar | Paleta: campo de 52px, linhas de 40px e o anel do projeto na coluna dos ícones |
| [Things 3](https://www.macstories.net/reviews/things-3-beauty-and-delight-in-a-task-manager/) (resenha) | Muito espaço, títulos fortes, cor só onde importa, listas divididas por cabeçalhos | Grupos da barra e do início; cor só em "Esperando você" |
| [Zed](https://zed.dev/blog/settings-ui) | Categorias à esquerda e controles à direita, com tudo descobrível | Configurações: um assunto por vez |

O anel de etapas é próprio. O progresso em pizza do Things 3 apareceu só num resultado de busca, não numa página lida.
