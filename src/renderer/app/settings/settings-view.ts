import { Component, ElementRef, inject, signal, viewChild } from '@angular/core';
import {
  STAGES,
  type AgentAccessView,
  type ProviderId,
  type ProviderStatus,
  type SavedVoiceInfo,
  type StageId,
  type VoiceChannel,
  type WorkflowSettings,
} from '../../../shared/contracts';
import { LINTEL_API } from '../core/api';
import { Confirm } from '../core/confirm';
import { formatDate, initial } from '../core/format';
import { icons } from '../core/icons';
import { providerIcons } from '../core/provider-icons';
import { Appearance } from '../core/appearance';
import { Workspace } from '../core/workspace';
import { ThemePicker } from './theme-picker';

@Component({
  selector: 'app-settings-view',
  imports: [ThemePicker],
  template: `
    <div class="tela">
      <nav class="indice" aria-label="Seções das configurações">
        @for (s of sections; track s.id) {
          <button [attr.data-secao]="s.id" [attr.aria-current]="section() === s.id ? 'page' : null" (click)="goTo(s.id)">
            <svg class="icon" viewBox="0 0 24 24"><path [attr.d]="s.icon" /></svg>
            {{ s.label }}
          </button>
        }
      </nav>
      <div class="rolagem" #pagina>
        <!-- Todas as seções ficam no DOM: trocar de seção não perde o que está digitado nem o andamento. -->
        <div class="pagina">
          <section [hidden]="section() !== 'aparencia'">
            <h2>Aparência</h2>
            <p class="resumo">Como o Lintel fica neste computador.</p>
            <h3 id="cfg-tema">Tema</h3>
            <app-theme-picker aria-labelledby="cfg-tema" />
            <h3>Fundo</h3>
            <div class="grupo">
              <div class="linha">
                <svg class="paisagem" viewBox="0 0 92 56" aria-hidden="true">
                  <rect class="ceu" width="92" height="56" />
                  <path class="aurora" d="M0 30C16 6 32 4 44 14s28 12 48 2v10C72 38 52 30 40 24S14 24 0 42Z" />
                  <path class="serra" d="M0 44l18-10 14 8 20-14 22 14 18-6v20H0Z" />
                  <rect class="lago" y="47" width="92" height="9" />
                </svg>
                <div class="info">
                  <span class="ui">Paisagem animada</span>
                  <span class="nota">Aparece no início e pausa quando você troca de janela. Desligar também tira o grão da tela.</span>
                </div>
                <button
                  class="interruptor"
                  role="switch"
                  data-testid="materials-toggle"
                  aria-label="Paisagem animada"
                  [attr.aria-checked]="look.settings().materials"
                  (click)="look.set({ theme: look.settings().theme, materials: !look.settings().materials })"
                >
                  <span></span>
                </button>
              </div>
            </div>
            @if (look.error(); as error) {
              <p class="erro" role="alert">{{ error }}</p>
            }
          </section>

          <section [hidden]="section() !== 'projetos'">
            <h2>Projetos</h2>
            <p class="resumo">Cada projeto é uma pasta sua, com o histórico guardado no git.</p>
            <div class="grupo">
              <div class="linha">
                <div class="info">
                  <span class="ui">Pasta dos projetos novos</span>
                  <span class="mono caminho" data-testid="default-root" [title]="root()">{{ root() }}</span>
                </div>
                <button class="btn" (click)="choose()">
                  <svg viewBox="0 0 24 24"><path [attr.d]="icons.folder" /></svg>
                  Trocar pasta
                </button>
              </div>
              <div class="linha">
                <div class="info">
                  <span class="ui">Restaurar uma cópia</span>
                  <span class="nota">Traz de volta um projeto copiado em Mais ações › Fazer cópia.</span>
                </div>
                <button class="btn" data-testid="restore-backup" [disabled]="restoring()" (click)="restoreBackup()">
                  <svg viewBox="0 0 24 24"><path [attr.d]="icons.history" /></svg>
                  {{ restoring() ? 'Restaurando…' : 'Escolher cópia' }}
                </button>
              </div>
            </div>
          </section>

          <section [hidden]="section() !== 'reunioes'">
            <h2>Reuniões</h2>
            <p class="resumo">O que acontece em volta da gravação.</p>
            <div class="grupo">
              <div class="linha">
                <div class="info">
                  <span class="ui">Avisar quando uma chamada começar</span>
                  <span class="nota">
                    O Lintel só olha qual programa usa o microfone. Nada sai deste computador, e nada é gravado sem você pedir. Um ditado
                    no navegador também avisa.
                  </span>
                </div>
                <button
                  class="interruptor"
                  role="switch"
                  data-testid="detect-calls-toggle"
                  aria-label="Avisar quando uma chamada começar"
                  [attr.aria-checked]="detectCalls()"
                  (click)="toggleDetectCalls()"
                >
                  <span></span>
                </button>
              </div>
              <div class="linha">
                <div class="info">
                  <span class="ui">Reduzir ruído <span class="selo">experimental</span></span>
                  <span class="nota">Limpa o áudio antes de separar quem falou.</span>
                </div>
                <button
                  class="interruptor"
                  role="switch"
                  data-testid="denoise-toggle"
                  aria-label="Reduzir ruído"
                  [attr.aria-checked]="denoise()"
                  (click)="toggleDenoise()"
                >
                  <span></span>
                </button>
              </div>
            </div>

            <h3>Vozes salvas</h3>
            <p class="sub">Servem para sugerir o nome na próxima reunião. Ficam só neste computador, e apagar não muda as transcrições.</p>
            <div class="grupo">
              @for (v of voices(); track v.id) {
                <div class="linha" data-testid="saved-voice">
                  <span class="rosto" aria-hidden="true">{{ initial(v.name) }}</span>
                  <div class="info">
                    <span class="ui">{{ v.name }}</span>
                    <span class="nota">
                      {{ v.meetings === 1 ? '1 reunião' : v.meetings + ' reuniões' }}, {{ channelLabel[v.channel] }}, atualizada em {{ formatDate(v.updatedAt) }}
                    </span>
                    @if (v.outdated) {
                      <span class="nota atencao">Modelo de voz antigo: dê o nome de novo numa reunião.</span>
                    }
                  </div>
                  <button
                    class="btn btn-ghost icone"
                    data-testid="delete-voice"
                    [title]="'Apagar a voz de ' + v.name"
                    [attr.aria-label]="'Apagar a voz de ' + v.name"
                    (click)="deleteVoice(v)"
                  >
                    <svg viewBox="0 0 24 24"><path [attr.d]="icons.trash" /></svg>
                  </button>
                </div>
              } @empty {
                <p class="nota vazio" data-testid="no-voices">Nenhuma voz salva. Dê nome a quem falou numa transcrição e ela aparece aqui.</p>
              }
              <div class="linha copia">
                <div class="info">
                  <label class="ui" for="senha-vozes">Cópia das vozes</label>
                  <span class="nota" id="senha-vozes-ajuda">
                    Um arquivo protegido por senha, de 10 caracteres ou mais, para levar a outro computador. Sem ela, ninguém recupera as vozes.
                  </span>
                </div>
                <div class="campos">
                  <input
                    class="input"
                    id="senha-vozes"
                    type="password"
                    autocomplete="off"
                    placeholder="Senha da cópia"
                    aria-describedby="senha-vozes-ajuda"
                    data-testid="voices-password"
                    [value]="password()"
                    (input)="password.set($any($event.target).value)"
                  />
                  <button class="btn" data-testid="save-voices" [disabled]="voicesBusy() || !voices().length || password().length < 10" (click)="backUpVoices()">Fazer cópia</button>
                  <button class="btn" data-testid="restore-voices" [disabled]="voicesBusy() || password().length < 10" (click)="restoreVoices()">Restaurar</button>
                </div>
                @if (voicesNote(); as note) {
                  <p class="nota" role="status" data-testid="voices-note">{{ note }}</p>
                }
              </div>
            </div>
          </section>

          <section [hidden]="section() !== 'provedores'">
            <h2>Provedores de IA</h2>
            <p class="resumo">O Lintel usa o login que você já tem no terminal. Ele não guarda senha nem chave.</p>
            <div class="cabeca">
              <h3>Neste computador</h3>
              <button class="btn btn-ghost" [disabled]="checking()" (click)="loadProviders()">
                {{ checking() ? 'Conferindo…' : 'Conferir de novo' }}
              </button>
            </div>
            <div class="grupo">
              @for (p of providers(); track p.id) {
                <div class="linha provedor" data-testid="provider-status">
                  <span class="marca" aria-hidden="true">
                    <svg viewBox="0 0 24 24">
                      <path [attr.d]="providerIcons[p.id].path" [attr.fill]="providerIcons[p.id].color" [attr.fill-rule]="providerIcons[p.id].rule" />
                    </svg>
                  </span>
                  <div class="info">
                    <span class="ui">{{ p.label }}&ngsp;</span>
                    <span class="nota" data-testid="provider-detail">{{ p.detail }}</span>
                    @if (p.consentAcceptedAt) {
                      <span class="nota">Aviso de dados aceito em {{ formatDate(p.consentAcceptedAt) }}.</span>
                    }
                  </div>
                  @if (p.installed && p.loggedIn) {
                    <span class="estado ok">Conectado</span>
                  } @else {
                    <button
                      class="btn"
                      [attr.aria-label]="(p.installed ? 'Como conectar o ' : 'Como instalar o ') + p.label"
                      [attr.aria-expanded]="help().has(p.id)"
                      [attr.aria-controls]="'cfg-ajuda-' + p.id"
                      (click)="toggleHelp(p.id)"
                    >
                      {{ p.installed ? 'Como conectar' : 'Como instalar' }}
                    </button>
                    <dl class="comandos" [id]="'cfg-ajuda-' + p.id" [hidden]="!help().has(p.id)">
                      @for (c of p.commands; track c.command) {
                        <dt class="nota">{{ c.label }}</dt>
                        <dd class="mono comando">{{ c.command }}</dd>
                      }
                    </dl>
                  }
                </div>
              } @empty {
                @if (checking()) {
                  @for (p of providerIds; track p.id) {
                    <div class="linha provedor">
                      <span class="marca" aria-hidden="true">
                        <svg viewBox="0 0 24 24">
                          <path [attr.d]="providerIcons[p.id].path" [attr.fill]="providerIcons[p.id].color" [attr.fill-rule]="providerIcons[p.id].rule" />
                        </svg>
                      </span>
                      <div class="info">
                        <span class="ui">{{ p.label }}</span>
                        <span class="nota">Conferindo o login…</span>
                      </div>
                    </div>
                  }
                } @else {
                  <p class="nota vazio">Nenhum provedor respondeu. Confira de novo.</p>
                }
              }
            </div>
            <p class="rodape">No primeiro uso de cada provedor aparece o aviso de dados.</p>

            @if (settings(); as s) {
              <h3>Quem faz cada etapa</h3>
              <p class="sub">O padrão vale nas etapas sem provedor próprio.</p>
              <div class="grupo">
                <div class="linha etapa">
                  <label class="info ui" for="cfg-padrao">Padrão</label>
                  <span class="escolha">
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                      <path [attr.d]="providerIcons[s.defaultProvider].path" [attr.fill]="providerIcons[s.defaultProvider].color" [attr.fill-rule]="providerIcons[s.defaultProvider].rule" />
                    </svg>
                    <select class="input" id="cfg-padrao" data-testid="default-provider" (change)="setDefault($any($event.target).value)">
                      @for (p of providerIds; track p.id) {
                        <option [value]="p.id" [selected]="p.id === s.defaultProvider">{{ p.label }}</option>
                      }
                    </select>
                  </span>
                </div>
                @for (stage of stages; track stage.id) {
                  @let chosen = s.stageProviders[stage.id] ?? s.defaultProvider;
                  <div class="linha etapa">
                    <label class="info ui" [attr.for]="'cfg-etapa-' + stage.id">{{ stage.label }}</label>
                    <span class="escolha">
                      <svg viewBox="0 0 24 24" aria-hidden="true">
                        <path [attr.d]="providerIcons[chosen].path" [attr.fill]="providerIcons[chosen].color" [attr.fill-rule]="providerIcons[chosen].rule" />
                      </svg>
                      <select
                        class="input"
                        [class.herda]="!s.stageProviders[stage.id]"
                        [id]="'cfg-etapa-' + stage.id"
                        [attr.data-testid]="'stage-provider-' + stage.id"
                        (change)="setStage(stage.id, $any($event.target).value)"
                      >
                        <option value="" [selected]="!s.stageProviders[stage.id]">{{ labelOf(s.defaultProvider) }}, o padrão</option>
                        @for (p of providerIds; track p.id) {
                          <option [value]="p.id" [selected]="p.id === s.stageProviders[stage.id]">{{ p.label }}</option>
                        }
                      </select>
                    </span>
                  </div>
                }
              </div>
            }
            <h3>Seu palpite</h3>
            <div class="grupo">
              <div class="linha">
                <div class="info">
                  <span class="ui">Perguntar seu palpite na espera da arquitetura</span>
                  <span class="nota">
                    Faz chamadas curtas a mais, que contam no uso da sua assinatura, ao mesmo provedor da arquitetura: uma na espera, com os
                    requisitos aprovados, e, se você responder, outra cada vez que as decisões mudarem, com as perguntas e as decisões, para
                    mostrar seu palpite ao lado da decisão certa. Suas respostas ficam só neste computador. “Não perguntar neste projeto”, no
                    cartão, para as duas chamadas ali. Ligar de novo volta a perguntar em todos os projetos.
                  </span>
                </div>
                <button
                  class="interruptor"
                  role="switch"
                  data-testid="hunches-toggle"
                  aria-label="Perguntar seu palpite na espera da arquitetura"
                  [attr.aria-checked]="hunches()"
                  (click)="toggleHunches()"
                >
                  <span></span>
                </button>
              </div>
              <div class="linha">
                <div class="info">
                  <span class="ui">Palpites guardados</span>
                  <span class="nota" role="status">{{ hunchesNote() }}</span>
                </div>
                <button class="btn perigo" data-testid="hunches-clear" (click)="clearHunches()">Apagar palpites</button>
              </div>
            </div>
          </section>

          <section [hidden]="section() !== 'agentes'">
            <h2>Outros agentes</h2>
            <p class="resumo">Deixe um agente de fora, como o Claude Code em outro repositório, consultar seus projetos. Ele só lê.</p>
            @if (access(); as a) {
              @if (!a.noticeAccepted) {
                <div class="grupo">
                  <div class="linha">
                    <div class="info">
                      <span class="ui">Antes de liberar o primeiro projeto</span>
                      <span class="nota">O texto dos projetos liberados vai para o provedor de IA desse agente; o áudio não. Confira na conta desse provedor se ele usa as conversas para treino.</span>
                    </div>
                    <button class="btn" data-testid="agent-notice-accept" (click)="acceptAgentNotice()">Aceitar aviso</button>
                  </div>
                </div>
              }
              <h3>Projetos liberados</h3>
              <div class="grupo">
                @for (p of a.projects; track p.id) {
                  <div class="linha" data-testid="agent-project">
                    <div class="info">
                      <span class="ui">{{ p.name }}</span>
                      @if (p.redacting === false) {
                        <span class="nota atencao" data-testid="agent-not-redacting">Não oculta dados pessoais: nomes, CPF e telefone saem como estão.</span>
                      } @else if (p.redacting === null) {
                        <span class="nota atencao">A pasta não pôde ser lida: nada sai deste projeto.</span>
                      } @else {
                        <span class="nota">Dados pessoais saem escondidos.</span>
                      }
                    </div>
                    <button
                      class="interruptor"
                      role="switch"
                      data-testid="agent-share-toggle"
                      [attr.data-project]="p.id"
                      [attr.aria-label]="'Liberar ' + p.name"
                      [attr.aria-checked]="p.shared"
                      [disabled]="!a.noticeAccepted"
                      (click)="setAgentAccess(p.id, !p.shared)"
                    >
                      <span></span>
                    </button>
                  </div>
                } @empty {
                  <p class="nota vazio">Nenhum projeto ainda.</p>
                }
              </div>
              <p class="rodape">O texto dos projetos liberados vai para o provedor de IA desse agente. O áudio não.</p>
              <h3>Conectar</h3>
              <div class="grupo">
                <div class="linha">
                  <div class="info">
                    <span class="ui">Claude Code</span>
                    <span class="nota">Cole o comando no PowerShell, uma vez só. Vale com o Lintel aberto ou fechado.</span>
                  </div>
                  <button class="btn" data-testid="agent-copy-command" (click)="copyAgentCommand(a.command)">
                    <svg viewBox="0 0 24 24"><path [attr.d]="copied() ? icons.check : icons.copy" /></svg>
                    {{ copied() ? 'Copiado' : 'Copiar comando' }}
                  </button>
                </div>
                <div class="linha">
                  <span class="info mono comando" data-testid="agent-command">{{ a.command }}</span>
                </div>
              </div>
            }
          </section>
        </div>
      </div>
    </div>
  `,
  styles: `
    :host {
      container-type: inline-size;
      flex: 1;
      min-height: 0;
      display: flex;
      background: var(--surface);
    }
    .tela {
      flex: 1;
      min-width: 0;
      display: flex;
    }
    .rolagem {
      flex: 1;
      min-width: 0;
      overflow-y: auto;
      scrollbar-gutter: stable;
    }
    .pagina {
      max-width: 640px;
      margin: 0 auto;
      padding: 44px var(--space-8) 72px;
      box-sizing: content-box;
    }
    /* Preso à moldura, na cor da conversa: é navegação, e a página rola ao lado. */
    .indice {
      flex: none;
      display: flex;
      flex-direction: column;
      gap: 2px;
      width: 216px;
      padding: var(--space-4) var(--space-3);
      overflow: auto;
      border-right: 1px solid var(--hair);
      background: var(--canvas);
    }
    .indice button {
      display: flex;
      align-items: center;
      gap: var(--space-3);
      height: 36px;
      padding: 0 var(--space-3);
      border: 0;
      border-radius: var(--radius-md);
      background: transparent;
      color: var(--text-muted);
      font: var(--font-ui);
      text-align: left;
      cursor: pointer;
      transition: background var(--motion-fast) var(--motion-easing);
    }
    .indice button:focus-visible {
      outline-offset: -2px;
    }
    /* Com zoom alto, o índice vira uma faixa em cima. */
    @container (max-width: 640px) {
      .tela {
        flex-direction: column;
      }
      .indice {
        flex-direction: row;
        width: auto;
        padding: var(--space-2) var(--space-3);
        border: 0;
        border-bottom: 1px solid var(--hair);
      }
      .indice button {
        flex: none;
      }
      .pagina {
        padding: var(--space-6) var(--space-4);
      }
    }
    .indice button:hover {
      background: var(--hover);
      color: var(--text);
    }
    .indice button[aria-current] {
      background: var(--selected);
      color: var(--text);
    }
    section {
      animation: entrar var(--motion-base) var(--motion-easing);
    }
    @keyframes entrar {
      from {
        opacity: 0;
      }
    }
    p,
    h2,
    h3,
    dl,
    dd {
      margin: 0;
    }
    h2 {
      font: 600 28px/34px var(--font-sans);
      letter-spacing: -0.03em;
    }
    .resumo {
      margin: 6px 0 var(--space-8);
      font: 400 15px/23px var(--font-sans);
      color: var(--text-muted);
      text-wrap: pretty;
    }
    h3 {
      margin: 36px 0 10px;
      font: 600 15px/22px var(--font-sans);
    }
    .resumo + h3,
    .resumo + .cabeca h3 {
      margin-top: 0;
    }
    .cabeca {
      display: flex;
      align-items: flex-end;
      justify-content: space-between;
      margin-bottom: 10px;
    }
    .cabeca h3 {
      margin-bottom: 0;
    }
    .sub,
    .rodape,
    .nota {
      font: 400 13px/19px var(--font-sans);
      color: var(--text-muted);
      text-wrap: pretty;
    }
    .sub {
      margin: -6px 0 14px;
    }
    .rodape {
      margin-top: var(--space-3);
    }
    /* Um painel só por assunto; dentro dele, filete, nunca outro cartão. */
    .grupo {
      border: 1px solid var(--border);
      border-radius: var(--radius-xl);
      background: var(--raised);
    }
    .linha {
      display: flex;
      align-items: center;
      gap: 20px;
      padding: var(--space-4) 18px;
    }
    .grupo > * + * {
      border-top: 1px solid var(--hair);
    }
    .info {
      flex: 1;
      min-width: 0;
      display: grid;
      gap: 2px;
    }
    .ui {
      display: flex;
      align-items: center;
      gap: var(--space-2);
      font: 550 14px/20px var(--font-sans);
    }
    .selo {
      font: 400 12px/18px var(--font-sans);
      color: var(--text-subtle);
    }
    .vazio {
      padding: var(--space-4) 18px;
    }
    .atencao {
      color: var(--warning);
    }
    .erro {
      margin-top: var(--space-3);
    }
    /* A paisagem do início em miniatura, nas cores do tema. */
    .paisagem {
      flex: none;
      width: 92px;
      height: 56px;
      border-radius: var(--radius-md);
    }
    .ceu {
      fill: var(--accent-subtle);
    }
    .aurora {
      fill: var(--accent);
      opacity: 0.55;
    }
    .serra {
      fill: var(--border-strong);
    }
    .lago {
      fill: var(--border);
    }
    .rosto {
      flex: none;
      display: grid;
      place-items: center;
      width: 32px;
      height: 32px;
      border-radius: 50%;
      background: var(--hover);
      font: 600 13px/1 var(--font-sans);
    }
    .copia {
      flex-direction: column;
      align-items: stretch;
      gap: var(--space-3);
    }
    .campos {
      display: flex;
      gap: var(--space-2);
    }
    .campos .input {
      flex: 1;
      min-width: 0;
    }
    .provedor {
      display: grid;
      grid-template-columns: 40px minmax(0, 1fr) auto;
      gap: 0 14px;
    }
    .marca {
      display: grid;
      place-items: center;
      width: 40px;
      height: 40px;
      border-radius: var(--radius-lg);
      background: var(--hover);
    }
    .marca svg {
      width: 20px;
      height: 20px;
    }
    .estado {
      display: flex;
      align-items: center;
      gap: 7px;
      font: var(--font-ui);
    }
    .estado.ok::before {
      content: '';
      width: 7px;
      height: 7px;
      border-radius: 50%;
      background: var(--success);
    }
    .comandos {
      grid-column: 2 / -1;
      margin-top: var(--space-3);
    }
    .comandos dt:not(:first-child) {
      margin-top: var(--space-2);
    }
    .comandos dd {
      width: fit-content;
      margin-top: var(--space-1);
      padding: 5px var(--space-2);
      border-radius: var(--radius-md);
      background: var(--hover);
    }
    .comando {
      line-height: 20px;
      overflow-wrap: anywhere;
      user-select: all;
    }
    .info.comando {
      color: var(--text-muted);
    }
    .caminho {
      overflow: hidden;
      color: var(--text-muted);
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .etapa {
      padding-block: 10px;
      padding-right: var(--space-3);
    }
    .etapa .ui {
      font-weight: 500;
    }
    .escolha {
      position: relative;
      flex: none;
      width: 220px;
    }
    .escolha svg {
      position: absolute;
      top: 9px;
      left: 10px;
      width: 14px;
      height: 14px;
      pointer-events: none;
    }
    .escolha select {
      padding-left: 32px;
    }
    .herda:not(:focus) {
      color: var(--text-muted);
    }
    [hidden] {
      display: none;
    }
  `,
})
export class SettingsView {
  protected readonly sections = [
    { id: 'aparencia', label: 'Aparência', icon: icons.client },
    { id: 'projetos', label: 'Projetos', icon: icons.folder },
    { id: 'reunioes', label: 'Reuniões', icon: icons.mic },
    { id: 'provedores', label: 'Provedores de IA', icon: icons.comment },
    { id: 'agentes', label: 'Outros agentes', icon: icons.external },
  ] as const;
  protected readonly section = signal<string>('aparencia');
  private readonly page = viewChild.required<ElementRef<HTMLElement>>('pagina');
  private readonly api = inject(LINTEL_API);
  private readonly confirm = inject(Confirm);
  protected readonly ws = inject(Workspace);
  protected readonly look = inject(Appearance);
  protected readonly icons = icons;
  protected readonly providerIcons = providerIcons;
  protected readonly formatDate = formatDate;
  protected readonly initial = initial;
  protected readonly stages = STAGES;
  protected readonly providerIds = [
    { id: 'claude', label: 'Claude Code' },
    { id: 'codex', label: 'Codex' },
    { id: 'opencode', label: 'OpenCode' },
  ] as const;
  protected readonly root = signal('');
  protected readonly providers = signal<ProviderStatus[]>([]);
  protected readonly settings = signal<WorkflowSettings | null>(null);
  protected readonly checking = signal(false);
  /** Provedores com os comandos de instalação ou login à vista. */
  protected readonly help = signal<ReadonlySet<ProviderId>>(new Set());
  protected readonly voices = signal<SavedVoiceInfo[]>([]);
  protected readonly denoise = signal(false);
  protected readonly detectCalls = signal(false);
  protected readonly hunches = signal(false);
  protected readonly hunchesNote = signal('Apaga as perguntas e as respostas de todos os projetos.');
  protected readonly restoring = signal(false);
  protected readonly password = signal('');
  protected readonly voicesBusy = signal(false);
  protected readonly voicesNote = signal('');
  protected readonly access = signal<AgentAccessView | null>(null);
  protected readonly copied = signal(false);
  protected readonly channelLabel: Record<VoiceChannel, string> = { microfone: 'pelo microfone', sistema: 'pela chamada' };

  constructor() {
    void this.api.settings.get().then((s) => {
      this.root.set(s.defaultRoot);
      this.denoise.set(s.denoise);
      this.detectCalls.set(s.detectCalls);
      this.hunches.set(s.hunches);
    });
    void this.ws.run(async () => this.voices.set(await this.api.meetings.voices()));
    void this.api.workflow.getSettings().then((s) => this.settings.set(s));
    void this.loadProviders();
    void this.ws.run(async () => this.access.set(await this.api.settings.agentAccess()));
  }

  protected goTo(id: string): void {
    this.section.set(id);
    this.page().nativeElement.scrollTop = 0;
  }

  protected toggleHelp(provider: ProviderId): void {
    this.help.update((open) => {
      const next = new Set(open);
      if (!next.delete(provider)) next.add(provider);
      return next;
    });
  }

  protected labelOf(provider: ProviderId): string {
    return this.providerIds.find((p) => p.id === provider)?.label ?? provider;
  }

  protected async loadProviders(): Promise<void> {
    this.checking.set(true);
    await this.ws.run(async () => this.providers.set(await this.api.workflow.providers()));
    this.checking.set(false);
  }

  protected async choose(): Promise<void> {
    const folder = await this.api.settings.chooseFolder();
    if (!folder) return;
    await this.ws.run(async () => this.root.set((await this.api.settings.setDefaultRoot(folder)).defaultRoot));
  }

  protected async restoreBackup(): Promise<void> {
    const folder = await this.api.settings.chooseFolder();
    if (!folder) return;
    this.restoring.set(true);
    await this.ws.restoreBackup(folder);
    this.restoring.set(false);
  }

  protected async backUpVoices(): Promise<void> {
    await this.withPassword(async (password) => {
      const path = await this.api.meetings.backUpVoices(password);
      return path && `Vozes salvas em ${path}.`;
    });
  }

  protected async restoreVoices(): Promise<void> {
    await this.withPassword(async (password) => {
      const result = await this.api.meetings.restoreVoices(password);
      if (!result) return null;
      this.voices.set(result.voices);
      const kept = result.kept ? ` ${result.kept} já estavam aqui iguais ou mais novas.` : '';
      return `Vozes restauradas: ${result.restored}.${kept}`;
    });
  }

  /** A senha só sai do campo quando deu certo; com o seletor cancelado ou erro, dá para tentar de novo. */
  private async withPassword(action: (password: string) => Promise<string | null>): Promise<void> {
    this.voicesNote.set('');
    this.voicesBusy.set(true);
    await this.ws.run(async () => {
      const note = await action(this.password());
      if (!note) return;
      this.voicesNote.set(note);
      this.password.set('');
    });
    this.voicesBusy.set(false);
  }

  protected async toggleDenoise(): Promise<void> {
    await this.ws.run(async () => this.denoise.set((await this.api.settings.setDenoise(!this.denoise())).denoise));
  }

  protected async toggleDetectCalls(): Promise<void> {
    await this.ws.run(async () => this.detectCalls.set((await this.api.settings.setDetectCalls(!this.detectCalls())).detectCalls));
  }

  protected async toggleHunches(): Promise<void> {
    await this.ws.run(async () => this.hunches.set((await this.api.settings.setHunches(!this.hunches())).hunches));
  }

  protected async clearHunches(): Promise<void> {
    if (!(await this.confirm.ask({ title: 'Apagar os palpites?', text: 'As perguntas e as suas respostas saem deste computador, em todos os projetos.', action: 'Apagar palpites', danger: true }))) return;
    await this.ws.run(async () => {
      const wiped = await this.api.hunch.clear();
      this.hunchesNote.set(
        wiped
          ? 'Palpites apagados.'
          : 'Os palpites saíram do Lintel, mas outro programa está usando os dados do app e uma cópia pode ter ficado no disco. Feche os agentes ligados ao Lintel e apague de novo.',
      );
    });
  }

  protected async acceptAgentNotice(): Promise<void> {
    await this.ws.run(async () => this.access.set(await this.api.settings.acceptAgentNotice()));
  }

  protected async setAgentAccess(projectId: string, shared: boolean): Promise<void> {
    await this.ws.run(async () => this.access.set(await this.api.settings.setAgentAccess(projectId, shared)));
  }

  protected async copyAgentCommand(command: string): Promise<void> {
    await this.ws.run(async () => {
      await navigator.clipboard.writeText(command);
      this.copied.set(true);
    });
  }

  protected async deleteVoice(voice: SavedVoiceInfo): Promise<void> {
    if (!(await this.confirm.ask({ title: `Apagar a voz de ${voice.name}?`, text: 'O Lintel deixa de sugerir esse nome pela voz.', action: 'Apagar voz', danger: true }))) return;
    await this.ws.run(async () => this.voices.set(await this.api.meetings.deleteVoice(voice.id)));
  }

  protected async setDefault(provider: ProviderId): Promise<void> {
    const current = this.settings();
    if (current) await this.save({ ...current, defaultProvider: provider });
  }

  protected async setStage(stage: StageId, provider: ProviderId | ''): Promise<void> {
    const current = this.settings();
    if (!current) return;
    const stageProviders = { ...current.stageProviders };
    if (provider) stageProviders[stage] = provider;
    else delete stageProviders[stage];
    await this.save({ ...current, stageProviders });
  }

  private async save(settings: WorkflowSettings): Promise<void> {
    await this.ws.run(async () => this.settings.set(await this.api.workflow.setSettings(settings)));
  }
}
