import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, DestroyRef, effect, ElementRef, inject, input, output, signal, untracked } from '@angular/core';
import {
  type AudioRetention,
  type ChosenTranscript,
  type ImportedTranscript,
  type MeetingMode,
  type MeetingSummary,
  type StageSummary,
  type TranscriptState,
} from '../../../shared/contracts';
import { LINTEL_API } from '../core/api';
import { Confirm } from '../core/confirm';
import { errorMessage, meetingName } from '../core/format';
import { icons } from '../core/icons';
import { AudioRetentionDialog } from './audio-retention-dialog';
import { CatchUpCard } from './catch-up';
import { ImportMenu, type ImportKind } from './import-menu';
import { ImportTranscriptDialog } from './import-transcript-dialog';
import { byMonth } from './meeting-groups';
import { clock, meter, Recorder, type RecorderState } from './recorder';
import { LineDrafts } from './line-drafts';
import { MeetingNav } from './meeting-nav';
import { StageIntro } from '../project/stage-intro';

const MODES: { id: MeetingMode; label: string; hint: string; icon: string }[] = [
  { id: 'online', label: 'Online', hint: 'Você no microfone, os outros pelo som do computador.', icon: icons.client },
  { id: 'presencial', label: 'Presencial', hint: 'Todo mundo na mesma sala, num microfone só.', icon: icons.mic },
  { id: 'hibrida', label: 'Híbrida', hint: 'Parte na sala, parte na chamada.', icon: icons.comment },
];

/** Estados que ainda precisam de atualização de progresso. */
const BUSY: (TranscriptState | undefined)[] = ['na-fila', 'baixando', 'removendo-eco', 'medindo', 'transcrevendo', 'separando-falantes'];
const POLL_MS = 2_000;
/** Pausa entre frases não é falta de som: só depois disso o medidor diz "Sem som". */
const QUIET_MS = 2_000;

/** Estados com uma porcentagem que anda. */
const MEASURED: (TranscriptState | undefined)[] = ['baixando', 'removendo-eco', 'transcrevendo'];

/**
 * Etapa Reuniões: a lista das gravadas numa coluna e, ao lado, preparar e gravar, anotar durante e o
 * que o painel do artefato projetar (a transcrição aberta ou os documentos da etapa).
 */
@Component({
  selector: 'app-meetings-panel',
  imports: [NgTemplateOutlet, AudioRetentionDialog, CatchUpCard, ImportMenu, ImportTranscriptDialog, StageIntro],
  host: { '(document:click)': 'dismissMenu($event)', '(keydown.escape)': 'closeMenu($event)' },
  template: `
    <div class="conteiner">
      <div class="reu rolagem" [class.lendo]="reading()" [class.sem-lista]="!meetings().length" [class.frente]="front()">
        @if (meetings().length) {
          <aside class="lista rolagem" aria-label="Reuniões">
            <div class="topo">
              <h2>Reuniões <span>{{ meetings().length }}</span></h2>
              @if (state() === 'fechado') {
                <button class="btn btn-ghost icone" data-testid="open-retention" title="Prazo do áudio" aria-label="Prazo do áudio" (click)="retentionOpen.set(true)">
                  <svg viewBox="0 0 24 24"><path [attr.d]="icons.timer" /></svg>
                </button>
                <app-import-menu (chosen)="choose($event)" />
              }
            </div>
            @if (state() === 'fechado') {
              <button class="btn nova" data-testid="new-recording" (click)="prepare()">
                <svg class="rec" viewBox="0 0 24 24"><path [attr.d]="icons.mic" /></svg>
                Nova gravação
              </button>
              @if (retention().expired.length; as n) {
                <div class="vencido" data-testid="retention-notice">
                  <span>{{ n === 1 ? '1 áudio passou' : n + ' áudios passaram' }} do prazo de {{ retention().days }} {{ retention().days === 1 ? 'dia' : 'dias' }}.</span>
                  <button class="btn btn-ghost" data-testid="review-expired" (click)="retentionOpen.set(true)">Rever</button>
                </div>
              }
            }
            @for (group of groups(); track group.label) {
              <h3 class="mes">{{ group.label }}</h3>
              @for (m of group.meetings; track m.id) {
                <div class="item" data-testid="meeting-item" [class.atual]="reading()?.meetingId === m.id">
                  <button
                    class="abrir"
                    [attr.data-testid]="m.transcript?.state === 'pronta' ? 'open-transcript' : null"
                    [attr.data-meeting]="m.id"
                    [attr.aria-current]="reading()?.meetingId === m.id ? 'true' : null"
                    [disabled]="m.transcript?.state !== 'pronta'"
                    (click)="open(m)"
                  >
                    <span class="nome" [title]="m.id">{{ name(m) }}</span>
                    <span class="caption">
                      <span class="tempo">{{ clock(m.durationSec) }}</span> · {{ modeLabel(m.mode) }}
                      @if (m.transcript; as t) {
                        <span class="transcricao" [class.aviso]="t.state === 'falhou'" [class.fora]="t.state === 'pronta'" [attr.title]="t.error" [attr.data-state]="t.state" data-testid="meeting-transcript">· {{ transcriptLabel(t.state, t.progress) }}</span>
                      }
                    </span>
                    <span class="selos">
                      @if (m.interrupted) {
                        <span class="selo aviso" data-testid="meeting-interrupted">interrompida</span>
                      }
                      @if (m.importedFrom === 'vtt') {
                        <span class="selo" data-testid="meeting-imported">Transcrição importada</span>
                      } @else {
                        @if (m.importedFrom === 'audio') {
                          <span class="selo" data-testid="meeting-imported">Gravação importada</span>
                        }
                        @if (m.example) {
                          <span class="selo">exemplo</span>
                        } @else if (!m.audio.length) {
                          <span class="selo">sem áudio</span>
                        }
                      }
                    </span>
                    @if (measured(m); as percent) {
                      <span class="andamento" aria-hidden="true"><span [style.width]="percent"></span></span>
                    }
                  </button>
                  @if (m.audio.length) {
                    <button class="btn btn-ghost icone mais" data-testid="meeting-menu" [attr.aria-label]="'Ações da reunião de ' + name(m)" title="Ações" aria-haspopup="menu" [attr.aria-expanded]="menu() === m.id" (click)="toggleMenu(m.id)">
                      <svg viewBox="0 0 24 24"><path [attr.d]="icons.more" /></svg>
                    </button>
                    <div class="menu" role="menu" [hidden]="menu() !== m.id">
                      @if (!m.transcript) {
                        <button role="menuitem" data-testid="transcribe" (click)="leaveMenu($event); transcribe(m)">Transcrever</button>
                      }
                      <button role="menuitem" data-testid="delete-audio" (click)="leaveMenu($event); deleteAudio(m)">
                        <svg class="icon" viewBox="0 0 24 24"><path [attr.d]="icons.trash" /></svg>
                        Apagar áudio
                      </button>
                    </div>
                  }
                  @if (m.audio.length && m.transcript?.state === 'falhou') {
                    <button class="btn btn-ghost refazer" data-testid="transcribe" (click)="transcribe(m)">Tentar de novo</button>
                  }
                </div>
              }
            }
          </aside>
        }
        <div class="lado rolagem">
          <div class="folha">
          @if (rec.error() ?? error(); as message) {
            <p class="erro" data-testid="rec-error">{{ message }}</p>
          }

          @if (setup()) {
            <section class="gravacao" data-testid="rec-setup">
              <h2 class="titulo-vazio" id="como-e">Como é a reunião?</h2>
              <p class="sub">O áudio e a transcrição ficam neste computador.</p>
              <div class="opcoes" role="radiogroup" aria-labelledby="como-e" (keydown)="stepMode($event)">
                @for (m of modes; track m.id) {
                  <button
                    role="radio"
                    [attr.aria-checked]="mode() === m.id"
                    [tabindex]="mode() === m.id ? 0 : -1"
                    [attr.data-testid]="'rec-mode-' + m.id"
                    (click)="setMode(m.id)"
                  >
                    <svg class="icon" viewBox="0 0 24 24"><path [attr.d]="m.icon" /></svg>
                    <b>{{ m.label }}</b>
                    <span>{{ m.hint }}</span>
                  </button>
                }
              </div>

              <div class="fontes">
                <label class="linha">
                  <b>Microfone</b>
                  <select class="input" data-testid="rec-mic" [disabled]="rec.starting()" (change)="setMic($any($event.target).value)">
                    <option value="" [selected]="!micId()">Padrão do Windows</option>
                    @if (micMissing()) {
                      <option [value]="micId()" selected>Microfone salvo (não encontrado)</option>
                    }
                    @for (mic of mics(); track mic.deviceId) {
                      @if (mic.deviceId !== 'default') {
                        <option [value]="mic.deviceId" [selected]="mic.deviceId === micId()">{{ mic.label || 'Microfone' }}</option>
                      }
                    }
                  </select>
                </label>
                @if (mode() !== 'presencial') {
                  <div class="linha">
                    <span id="de-fone"><b>Estou de fone</b><small>Evita que a voz dos outros entre duas vezes.</small></span>
                    <button
                      class="interruptor"
                      role="switch"
                      data-testid="rec-headphones"
                      aria-labelledby="de-fone"
                      [attr.aria-checked]="headphones()"
                      (click)="headphones.set(!headphones())"
                    >
                      <span></span>
                    </button>
                  </div>
                }
                <div class="linha">
                  <ng-container [ngTemplateOutlet]="medidores" />
                </div>
              </div>

              <div class="acoes">
                <button class="btn btn-ghost cancelar" data-testid="rec-cancel" (click)="cancel()">Cancelar</button>
                @if (rec.openFailed()) {
                  <button class="btn btn-primary" data-testid="rec-retry" (click)="setMic(micId() ?? '')">Tentar de novo</button>
                } @else {
                  <button class="btn btn-primary" data-testid="rec-start" [disabled]="state() !== 'pronto'" (click)="start()">
                    <span class="ponto-rec"></span>
                    Começar a gravar
                  </button>
                }
              </div>
            </section>
          }

          @if ((state() === 'gravando' || state() === 'parando') && rec.projectId() !== projectId()) {
            <section class="gravacao" data-testid="rec-elsewhere">
              <h3><span class="ponto-rec vivo"></span>Gravando em outro projeto</h3>
              <p class="sub">Pare aquela gravação antes de começar uma aqui.</p>
            </section>
          } @else if (state() === 'gravando' || state() === 'parando') {
            <section class="gravacao" data-testid="rec-live">
              <div class="palco">
                <p class="estado"><span class="ponto-rec vivo"></span>{{ state() === 'parando' ? 'Salvando…' : 'Gravando' }}</p>
                <p class="timer" data-testid="rec-timer">{{ clock(rec.elapsed()) }}</p>
                <div class="onda" aria-hidden="true">
                  @for (bar of rec.trace(); track $index) {
                    <i [style.transform]="'scaleY(' + (0.08 + bar * 0.0092) + ')'"></i>
                  }
                </div>
                <div class="acoes">
                  <button class="btn" data-testid="rec-mini" title="Acompanhar e anotar numa janela pequena, sempre visível" (click)="openMini()">
                    Mini janela
                  </button>
                  <button class="btn btn-primary" data-testid="rec-stop" [disabled]="state() === 'parando'" (click)="stop()">
                    <svg viewBox="0 0 24 24"><path [attr.d]="icons.stop" /></svg>
                    {{ state() === 'parando' ? 'Parando…' : 'Parar e transcrever' }}
                  </button>
                </div>
              </div>
              <ng-container [ngTemplateOutlet]="medidores" />
              @if (rec.leak()) {
                <p class="caption vazamento" data-testid="rec-leak">
                  O microfone está captando o som da chamada, mesmo de fone. O eco sai na transcrição.
                </p>
              }

              <h3 id="suas-notas">Suas notas</h3>
              <input
                class="input anotar"
                data-testid="rec-note"
                aria-labelledby="suas-notas"
                placeholder="Anote algo e aperte Enter"
                [disabled]="state() === 'parando'"
                (keydown.enter)="addNote($any($event.target))"
              />
              @for (note of notes(); track $index) {
                <p class="nota"><span class="mono tempo">{{ clock(note.at) }}</span><span>{{ note.text }}</span></p>
              }
              <app-catch-up />
              @if (draft().length) {
                <div class="ao-vivo" data-testid="rec-draft">
                  <h3>Ao vivo</h3>
                  <p class="sub">Rascunho. A transcrição final sai quando você parar.</p>
                  @for (line of draft(); track line.id) {
                    <p class="nota fala">
                      <span class="mono tempo">{{ clock(line.at) }}</span>
                      <span>
                        @if (line.track) {
                          <b>{{ line.track === 'mic' ? 'Você' : 'Outros' }}</b>
                        }
                        {{ line.text }}
                        @if (line.partial) {
                          <span class="palpite">{{ line.partial }}</span>
                        }
                      </span>
                    </p>
                  }
                </div>
              }
            </section>
          }

          @if (!meetings().length && state() === 'fechado' && !setup()) {
            <app-stage-intro stage="reunioes" [stages]="stages()">
              <button class="btn btn-primary" data-testid="new-recording" (click)="prepare()">
                <svg viewBox="0 0 24 24"><path [attr.d]="icons.mic" /></svg>
                Nova gravação
              </button>
              <app-import-menu class="a-esquerda" (chosen)="choose($event)" />
              <div extra class="modos" role="group" aria-label="Gravar já no modo certo">
                @for (m of modes; track m.id) {
                  <button (click)="prepare(m.id)">
                    <svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="m.icon" /></svg>
                    <span><b>{{ m.label }}</b>{{ m.hint }}</span>
                    <svg class="icon seta" viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="icons.chevronRight" /></svg>
                  </button>
                }
              </div>
            </app-stage-intro>
          }
          @if (meetings().length && !reading() && state() === 'fechado' && !setup()) {
            <p class="caption escolha">Escolha uma reunião na lista para ler a transcrição.</p>
          }
          <ng-content />
          </div>
        </div>
      </div>
    </div>

    <ng-template #medidores>
      <div class="medidores">
        <div class="medidor">
          <span>Sua voz</span>
          <span class="barra"><span [style.transform]="'scaleX(' + micLevel() / 100 + ')'"></span></span>
          <span class="som">{{ heard().mic ? 'Ouvindo' : 'Sem som' }}</span>
        </div>
        @if ((rec.meeting()?.mode ?? mode()) !== 'presencial') {
          <div class="medidor">
            <span>A chamada</span>
            <span class="barra"><span [style.transform]="'scaleX(' + sysLevel() / 100 + ')'"></span></span>
            <span class="som">{{ heard().sistema ? 'Ouvindo' : 'Sem som' }}</span>
          </div>
        }
      </div>
    </ng-template>

    @if (retentionOpen()) {
      <app-audio-retention-dialog
        [projectId]="projectId()"
        [retention]="retention()"
        (changed)="retentionChanged($event)"
        (closed)="retentionOpen.set(false)"
      />
    }

    @if (importing(); as current) {
      <app-import-transcript-dialog
        [projectId]="projectId()"
        [kind]="current.kind"
        [chosen]="current.chosen"
        (imported)="imported($event)"
        (closed)="closeImport()"
      />
    }
  `,
  styles: `
    :host {
      display: flex;
      flex: 1;
      min-height: 0;
    }
    .conteiner {
      flex: 1;
      min-width: 0;
      container-type: inline-size;
    }
    /* Estreito: uma coluna só, e a transcrição toma o lugar da lista. */
    .reu {
      display: flex;
      flex-direction: column;
      height: 100%;
      overflow-y: auto;
    }
    .lista {
      flex: none;
      display: flex;
      flex-direction: column;
      gap: var(--space-1);
      padding: var(--space-4) var(--space-3);
    }
    .lendo .lista {
      display: none;
    }
    .lado {
      flex: 1 0 auto;
    }
    /* Preparando, gravando ou com erro, isso vem antes da lista. */
    .frente .lado {
      order: -1;
    }
    /* Largura de leitura, a mesma dos documentos das outras etapas. */
    .folha {
      max-width: 720px;
      margin: 0 auto;
      padding: 40px clamp(16px, 4vw, 44px) 64px;
      display: flex;
      flex-direction: column;
      gap: var(--space-6);
    }
    .escolha {
      display: none;
      margin: 0;
    }
    @container (min-width: 720px) {
      .reu {
        display: grid;
        grid-template-columns: 272px minmax(0, 1fr);
        grid-template-rows: minmax(0, 1fr);
        overflow: hidden;
      }
      .reu.sem-lista {
        grid-template-columns: minmax(0, 1fr);
      }
      .lista,
      .lendo .lista {
        display: flex;
        min-height: 0;
        overflow-y: auto;
        border-right: 1px solid var(--hair);
      }
      .lado {
        min-height: 0;
        overflow-y: auto;
      }
      .frente .lado {
        order: 0;
      }
      /* Só quando não há documento depois dele. */
      .escolha:last-child {
        display: block;
      }
    }
    .topo {
      display: flex;
      align-items: center;
      gap: var(--space-1);
      padding-left: var(--space-2);
    }
    h2:not(.titulo-vazio) {
      margin: 0;
      font: 600 15px/22px var(--font-sans);
      letter-spacing: -0.01em;
    }
    .topo h2 {
      flex: 1;
    }
    .topo h2 span {
      margin-left: 2px;
      font-weight: 400;
      color: var(--text-subtle);
    }
    .nova {
      flex: none;
      justify-content: center;
      margin: var(--space-2) 0 0;
    }
    .vencido {
      margin-top: var(--space-2);
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-2);
      padding-left: var(--space-2);
      font: var(--font-caption);
      color: var(--text-muted);
    }
    .mes {
      margin: var(--space-3) 0 0;
      padding: 0 var(--space-2);
      font: var(--font-caption);
      color: var(--text-muted);
    }
    /* Os modos numa lista só, com cara de clicável: cada um já abre a gravação do jeito certo. */
    .modos {
      margin-top: var(--space-8);
      border: 1px solid var(--border);
      border-radius: var(--radius-lg);
      background: var(--raised);
      overflow: hidden;
    }
    .modos button {
      display: flex;
      align-items: center;
      gap: var(--space-3);
      width: 100%;
      padding: 10px var(--space-3);
      border: 0;
      background: transparent;
      color: var(--text-muted);
      font: 400 13px/18px var(--font-sans);
      text-align: left;
      cursor: pointer;
    }
    .modos button + button {
      border-top: 1px solid var(--hair);
    }
    .modos button:hover {
      background: var(--hover);
    }
    .modos button:focus-visible {
      outline-offset: -2px;
      border-radius: var(--radius-lg);
    }
    .modos span {
      flex: 1;
      min-width: 0;
    }
    .modos b {
      display: block;
      color: var(--text);
      font: var(--font-ui);
      font-weight: 600;
    }
    .seta {
      color: var(--text-subtle);
    }
    .gravacao {
      width: 100%;
      max-width: 576px;
      margin: 0 auto;
      padding-top: var(--space-6);
    }
    .gravacao h3 {
      display: flex;
      align-items: center;
      gap: var(--space-2);
      margin: 40px 0 var(--space-2);
      font: 600 15px/22px var(--font-sans);
    }
    .gravacao h3:first-child {
      margin-top: 0;
    }
    .sub {
      margin: var(--space-1) 0 0;
      color: var(--text-muted);
      text-wrap: pretty;
    }
    .opcoes {
      display: grid;
      gap: var(--space-2);
      margin: 28px 0 var(--space-4);
    }
    .opcoes button {
      display: grid;
      align-content: start;
      gap: 2px;
      padding: var(--space-4);
      border: 1px solid var(--border);
      border-radius: var(--radius-xl);
      background: var(--raised);
      color: var(--text);
      font: var(--font-ui);
      text-align: left;
      cursor: pointer;
      transition: border-color var(--motion-fast) var(--motion-easing);
    }
    .opcoes button:hover {
      border-color: var(--border-strong);
    }
    .opcoes [aria-checked='true'],
    .opcoes [aria-checked='true']:hover {
      border-color: var(--accent);
      box-shadow: inset 0 0 0 1px var(--accent);
    }
    .opcoes .icon {
      margin-bottom: var(--space-2);
      color: var(--text-muted);
    }
    .opcoes [aria-checked='true'] .icon {
      color: var(--accent);
    }
    .gravacao b {
      font-weight: 600;
    }
    .opcoes span,
    .linha small {
      font: 400 13px/18px var(--font-sans);
      color: var(--text-muted);
    }
    @container (min-width: 560px) {
      .opcoes {
        grid-template-columns: repeat(3, 1fr);
      }
    }
    .fontes {
      border: 1px solid var(--border);
      border-radius: var(--radius-xl);
      background: var(--raised);
    }
    .linha {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-4);
      padding: var(--space-4);
      font: var(--font-ui);
    }
    .linha + .linha {
      border-top: 1px solid var(--hair);
    }
    .linha small {
      display: block;
    }
    .linha .input {
      width: auto;
      min-width: 0;
      max-width: 320px;
    }
    .medidores {
      flex: 1;
      display: grid;
      gap: var(--space-2);
      font: var(--font-ui);
    }
    .medidor {
      display: grid;
      grid-template-columns: 76px 1fr 60px;
      align-items: center;
      gap: var(--space-3);
    }
    /* Uma barra só, recortada em segmentos: 36 elementos por fonte custariam a cada nível. */
    .barra {
      height: 12px;
      background: var(--selected);
      mask-image: repeating-linear-gradient(to right, #000 0 7px, transparent 7px 10px);
    }
    .barra span {
      display: block;
      height: 100%;
      transform-origin: left;
      background: var(--accent);
    }
    .som {
      color: var(--text-muted);
      text-align: right;
    }
    .acoes {
      display: flex;
      justify-content: flex-end;
      gap: var(--space-2);
      margin-top: 20px;
    }
    .cancelar {
      height: 32px;
      padding: 0 var(--space-3);
    }
    .ponto-rec {
      width: 8px;
      height: 8px;
      flex: none;
      border-radius: 50%;
      background: currentColor;
    }
    .ponto-rec.vivo {
      background: var(--danger);
      animation: vivo 1.6s ease-in-out infinite;
    }
    @keyframes vivo {
      50% {
        opacity: 0.35;
      }
    }
    .palco {
      margin-bottom: var(--space-6);
      text-align: center;
    }
    .palco .acoes {
      justify-content: center;
    }
    .palco .btn-primary svg {
      fill: currentColor;
    }
    .estado {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: var(--space-2);
      margin: 0;
      font: var(--font-ui);
    }
    .timer {
      margin: var(--space-1) 0 var(--space-3);
      font: 600 56px/64px var(--font-sans);
      letter-spacing: -0.04em;
      font-variant-numeric: tabular-nums;
    }
    /* As barras mais velhas apagam. */
    .onda {
      display: flex;
      gap: 3px;
      height: 44px;
      mask-image: linear-gradient(to right, transparent, #000 40%);
    }
    .onda i {
      flex: 1;
      border-radius: 2px;
      background: var(--accent);
    }
    .vazamento {
      margin: var(--space-3) 0 0;
      color: var(--warning);
    }
    .anotar {
      width: 100%;
      height: 40px;
    }
    .nota {
      display: grid;
      grid-template-columns: 56px 1fr;
      margin: 0;
      padding: 10px 0;
      border-bottom: 1px solid var(--hair);
      font: var(--font-body);
      overflow-wrap: anywhere;
    }
    .ao-vivo {
      margin-top: 40px;
    }
    .nota:last-child {
      border: 0;
    }
    .fala {
      color: var(--text-muted);
    }
    .palpite {
      color: var(--text-subtle);
    }
    .tempo {
      color: var(--text-subtle);
      font-variant-numeric: tabular-nums;
    }
    .item {
      position: relative;
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      border-radius: var(--radius-lg);
    }
    .item:hover {
      background: var(--hover);
    }
    .item.atual {
      background: var(--selected);
    }
    .abrir {
      display: flex;
      flex-direction: column;
      gap: 2px;
      width: 100%;
      padding: var(--space-2) 36px var(--space-2) var(--space-2);
      border: 0;
      border-radius: var(--radius-lg);
      background: transparent;
      color: var(--text);
      text-align: left;
      cursor: pointer;
    }
    .abrir:disabled {
      cursor: default;
    }
    /* Sobre o fundo de seleção o texto apagado perde contraste. */
    .item .caption,
    .item .tempo,
    .item .selo {
      color: var(--text-muted);
    }
    .selos {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-1);
    }
    .andamento {
      height: 3px;
      margin-top: var(--space-1);
      border-radius: var(--radius-sm);
      background: var(--border);
      overflow: hidden;
    }
    .andamento span {
      display: block;
      height: 100%;
      background: var(--accent);
    }
    .mais {
      position: absolute;
      top: var(--space-2);
      right: var(--space-1);
    }
    .menu {
      top: 36px;
      right: var(--space-1);
    }
    .refazer {
      margin: 0 0 var(--space-1);
    }
    .selos:empty,
    .menu[hidden],
    .fora {
      display: none;
    }
    .nome {
      font: 500 14px/21px var(--font-sans);
    }
    .transcricao {
      font-variant-numeric: tabular-nums;
    }
    .transcricao.aviso {
      color: var(--warning);
    }
    .selo {
      padding: 0 var(--space-2);
      border-radius: var(--radius-sm);
      background: var(--hover);
      font: var(--font-caption);
      color: var(--text-muted);
    }
    .selo.aviso {
      color: var(--warning);
    }
  `,
})
export class MeetingsPanel {
  private readonly api = inject(LINTEL_API);
  private readonly confirm = inject(Confirm);
  protected readonly rec = inject(Recorder);
  protected readonly nav = inject(MeetingNav);
  private readonly drafts = inject(LineDrafts);
  protected readonly icons = icons;
  protected readonly modes = MODES;
  protected readonly clock = clock;

  readonly projectId = input.required<string>();
  readonly stages = input.required<readonly StageSummary[]>();
  /** Uma gravação ou uma transcrição terminou: a pasta da etapa ganhou arquivos. */
  readonly stopped = output();

  protected readonly meetings = signal<MeetingSummary[]>([]);
  protected readonly retention = signal<AudioRetention>({ days: null, expired: [] });
  protected readonly retentionOpen = signal(false);
  protected readonly mics = signal<MediaDeviceInfo[]>([]);
  protected readonly mode = signal<MeetingMode>('online');
  protected readonly micId = signal<string | null>(null);
  /** O microfone escolhido saiu da lista. Lista vazia sem falha é a que ainda não chegou. */
  protected readonly micMissing = computed(
    () => !!this.micId() && (this.mics().length > 0 || this.rec.openFailed()) && !this.mics().some((m) => m.deviceId === this.micId()),
  );
  protected readonly headphones = signal(false);
  protected readonly error = signal<string | null>(null);
  /** O arquivo escolhido (VTT ou gravação), enquanto a pessoa confirma a data e a importação anda. */
  protected readonly importing = signal<{ kind: ImportKind; chosen: ChosenTranscript } | null>(null);

  protected readonly state = this.rec.state;
  protected readonly micLevel = computed(() => meter(this.rec.levels().mic));
  /** As últimas falas do rascunho: o cartão não cresce sem fim numa reunião longa. */
  protected readonly draft = computed(() => this.rec.draft().slice(-8));
  protected readonly sysLevel = computed(() => meter(this.rec.levels().sistema));
  /** A mais nova em cima, junto do campo. */
  protected readonly notes = computed(() => [...this.rec.notes()].reverse());
  /** Se cada fonte deu sinal nos últimos segundos. */
  protected readonly heard = signal({ mic: false, sistema: false });
  private lastSound = { mic: -Infinity, sistema: -Infinity };
  /** A preparação continua na tela quando o áudio não abre: é nela que se troca o microfone. */
  protected readonly setup = computed(() => ['preparando', 'pronto'].includes(this.state()) || (this.state() === 'fechado' && this.rec.openFailed()));

  /** A reunião aberta ao lado, se for deste projeto. */
  protected readonly reading = computed(() => {
    const reading = this.nav.reading();
    return reading?.projectId === this.projectId() ? reading : null;
  });
  protected readonly groups = computed(() => byMonth(this.meetings()));
  /** Preparando, gravando ou com erro: isso fica no alto da coluna da direita. */
  protected readonly front = computed(() => this.state() !== 'fechado' || !!this.rec.error() || !!this.error());
  /** A reunião com o menu de ações aberto. */
  protected readonly menu = signal<string | null>(null);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private lastRead: string | null = null;
  private lastState: RecorderState | null = null;

  private poll: ReturnType<typeof setTimeout> | undefined;
  private visit = { pending: Promise.resolve(), nextFull: 0 };
  private destroyed = false;
  /** A releitura mais nova que segura um aviso: só ela pode dá-lo por visto. */
  private keeping: object | null = null;

  constructor() {
    inject(DestroyRef).onDestroy(this.rec.onStopped((id) => void this.afterStop(id)));
    inject(DestroyRef).onDestroy(() => (this.destroyed = true));
    effect(() => {
      const id = this.reading()?.meetingId ?? null;
      untracked(() => this.followFocus(id));
    });
    effect(() => {
      const state = this.state();
      untracked(() => this.followState(state));
    });
    effect(() => {
      const levels = this.rec.levels();
      const open = ['pronto', 'gravando', 'parando'].includes(this.state()) || this.rec.starting();
      if (!open) this.lastSound = { mic: -Infinity, sistema: -Infinity };
      const now = performance.now();
      if (meter(levels.mic)) this.lastSound.mic = now;
      if (meter(levels.sistema)) this.lastSound.sistema = now;
      this.heard.set({ mic: now - this.lastSound.mic < QUIET_MS, sistema: now - this.lastSound.sistema < QUIET_MS });
    });
    // Com a transcrição rolada, o que entra no alto ficaria fora da vista.
    effect(() => {
      if (this.front()) this.host.nativeElement.querySelectorAll('.rolagem:not(.lista)').forEach((el) => el.scrollTo({ top: 0 }));
    });
    effect((cleanup) => {
      const projectId = this.projectId();
      untracked(() => void this.openProject(projectId));
      cleanup(() => {
        clearTimeout(this.poll);
        // Uma resposta antiga não pertence nem a uma nova visita ao mesmo projeto.
        this.visit = { pending: Promise.resolve(), nextFull: 0 };
        // Esquecida aberta, a preparação deixaria o microfone ligado e voltaria com outro modo na tela.
        if (untracked(this.setup)) void this.rec.close();
      });
    });
  }

  /** Com uma coluna só, abrir esconde a lista: o foco vai para o "Voltar", e volta à reunião na saída. */
  private followFocus(id: string | null): void {
    const last = this.lastRead;
    this.lastRead = id;
    if (!id && !last) return;
    requestAnimationFrame(() => {
      const root = this.host.nativeElement;
      if (document.activeElement !== document.body) return;
      root.querySelector<HTMLElement>(id ? '[data-testid="transcript-back"]' : `[data-meeting="${last}"]`)?.focus();
    });
  }

  /** O botão clicado some a cada passo da gravação: o foco vai para o que se usa em seguida. */
  private followState(state: RecorderState): void {
    const last = this.lastState;
    this.lastState = state;
    if (last && last !== state) this.focusNext();
  }

  private focusNext(): void {
    requestAnimationFrame(() => {
      if (document.activeElement !== document.body) return;
      const next = this.setup() ? '[data-testid="rec-setup"] [aria-checked="true"]' : this.state() === 'gravando' ? '[data-testid="rec-note"]' : '[data-testid="new-recording"]';
      this.host.nativeElement.querySelector<HTMLElement>(next)?.focus();
    });
  }

  protected open(meeting: MeetingSummary): void {
    this.nav.open(this.projectId(), meeting.id);
  }

  protected toggleMenu(id: string): void {
    this.menu.update((open) => (open === id ? null : id));
  }

  protected dismissMenu(event: Event): void {
    if (!(event.target as Element).closest?.('.menu, .mais')) this.menu.set(null);
  }

  protected closeMenu(event: Event): void {
    if (!this.menu()) return;
    // O Esc só fecha o menu, não o painel em volta; e o foco volta ao botão dele.
    event.stopPropagation();
    this.leaveMenu(event);
  }

  /** O item clicado some com o menu: o foco volta ao "…", e é para lá que o diálogo o devolve. */
  protected leaveMenu(event: Event): void {
    this.menu.set(null);
    (event.target as Element).closest('.item')?.querySelector<HTMLElement>('.mais')?.focus();
  }

  /** A porcentagem de quem está no meio de uma etapa que a mede. */
  protected measured({ transcript }: MeetingSummary): string | null {
    return transcript && MEASURED.includes(transcript.state) ? `${Math.round(transcript.progress * 100)}%` : null;
  }

  private openProject(projectId: string): Promise<void> {
    this.meetings.set([]);
    this.retention.set({ days: null, expired: [] });
    this.retentionOpen.set(false);
    this.importing.set(null);
    return this.refreshKeeping(projectId);
  }

  /** Uma carga manual espera a anterior. Só a última arma o próximo temporizador. */
  private refresh(projectId: string, options: { progressOnly?: boolean; transcribeId?: string } = {}): Promise<void> {
    clearTimeout(this.poll);
    const visit = this.visit;
    const current = (): boolean => this.visit === visit && this.projectId() === projectId;
    const request = visit.pending.then(async () => {
      if (!current()) return;
      // Mesmo em jobs longos, conferir os prazos e as outras reuniões a cada minuto.
      const progressOnly = options.progressOnly && Date.now() < visit.nextFull;
      const updated = progressOnly && await this.updateProgress(projectId, current);
      if (!updated && current()) {
        await this.load(projectId, current, options.transcribeId);
        visit.nextFull = Date.now() + 60_000;
      }
      if (!current() || visit.pending !== request) return;
      const hasBusyMeeting = this.meetings().some((m) => BUSY.includes(m.transcript?.state));
      if (hasBusyMeeting) {
        this.poll = setTimeout(() => void this.refresh(projectId, { progressOnly: true }), POLL_MS);
      }
    });
    visit.pending = request;
    return request;
  }

  /**
   * Relê a lista sem que um erro dela tome o lugar do aviso de não importar outra vez. O aviso só
   * deixa de estar guardado quando a última lista pedida nesta visita termina: se a pessoa sair
   * antes, a próxima visita ao projeto o mostra.
   */
  private async refreshKeeping(projectId: string): Promise<void> {
    const visit = this.visit;
    const turn = (this.keeping = {});
    this.error.set(this.nav.importWarning(projectId));
    await this.refresh(projectId);
    const warning = this.nav.importWarning(projectId);
    if (!warning || this.destroyed || this.visit !== visit) return;
    this.error.set(warning);
    if (this.keeping === turn) this.nav.forgetImportWarning(projectId);
  }

  private async updateProgress(projectId: string, current: () => boolean): Promise<boolean> {
    const rows = this.meetings();
    const updates = new Map<string, MeetingSummary>();
    try {
      for (const row of rows) {
        if (!BUSY.includes(row.transcript?.state)) continue;
        const summary = await this.api.meetings.summary(projectId, row.id);
        if (!current() || summary.id !== row.id || !BUSY.includes(summary.transcript?.state)) return false;
        updates.set(row.id, summary);
      }
    } catch {
      // Uma pasta removida ou ilegível exige reconciliar a lista inteira.
      return false;
    }
    this.meetings.set(rows.map((row) => updates.get(row.id) ?? row));
    return true;
  }

  protected transcriptLabel(state: TranscriptState, progress: number): string {
    const percent = `${Math.round(progress * 100)}%`;
    switch (state) {
      case 'na-fila':
        return 'transcrição na fila';
      case 'baixando':
        return `baixando modelo ${percent}`;
      case 'removendo-eco':
        return `removendo o eco ${percent}`;
      case 'medindo':
        return 'medindo o computador';
      case 'transcrevendo':
        return `transcrevendo ${percent}`;
      case 'separando-falantes':
        return 'separando quem falou';
      case 'pronta':
        return 'transcrita';
      case 'falhou':
        return 'transcrição falhou';
    }
  }

  /** "Hoje, 23:58": o id da pasta só no title. */
  protected name(meeting: MeetingSummary): string {
    const name = meetingName(meeting.id);
    return name.charAt(0).toUpperCase() + name.slice(1);
  }

  protected modeLabel(mode: MeetingMode): string {
    return MODES.find((m) => m.id === mode)?.label ?? mode;
  }

  private async load(projectId: string, current = () => true, transcribeId?: string): Promise<void> {
    try {
      const before = this.meetings();
      const meetings = transcribeId
        ? await this.api.meetings.transcribe(projectId, transcribeId)
        : await this.api.meetings.list(projectId);
      if (!current()) return;
      this.meetings.set(meetings);
      this.tellReader(projectId, before, meetings);
      const wasBusy = new Map<string, boolean>();
      for (const { id, transcript } of before) {
        if (!wasBusy.has(id)) wasBusy.set(id, BUSY.includes(transcript?.state));
      }
      // A reunião cuja pasta sumiu leva junto o rascunho dela.
      const ids = new Set(meetings.map((m) => m.id));
      if ([...wasBusy.keys()].some((id) => !ids.has(id))) void this.drafts.load();
      const retention = await this.api.meetings.expiredAudio(projectId);
      if (!current()) return;
      this.retention.set(retention);
      // Uma transcrição que acabou de ficar pronta pôs arquivos na pasta da etapa.
      const finished = meetings.some((m) => m.transcript?.state === 'pronta' && wasBusy.get(m.id));
      if (finished) this.stopped.emit();
    } catch (error) {
      if (current()) this.error.set(errorMessage(error));
    }
  }

  /** A transcrição aberta ao lado só precisa reler quando o texto saiu ou o áudio mudou. */
  private tellReader(projectId: string, before: MeetingSummary[], after: MeetingSummary[]): void {
    const id = this.nav.reading()?.meetingId;
    const was = before.find((m) => m.id === id);
    const now = after.find((m) => m.id === id);
    if (!id || !was || !now) return;
    const finished = now.transcript?.state === 'pronta' && was.transcript?.state !== 'pronta';
    if (finished || was.audio.length !== now.audio.length) this.nav.touched(projectId, id);
  }

  /** O diálogo já traz o prazo novo; a lista é relida para mostrar o que foi apagado. */
  protected async retentionChanged(retention: AudioRetention): Promise<void> {
    this.retention.set(retention);
    await this.refresh(this.projectId());
  }

  protected async choose(kind: ImportKind): Promise<void> {
    this.error.set(null);
    const visit = this.visit;
    try {
      const { meetings } = this.api;
      const chosen = await (kind === 'vtt' ? meetings.chooseTranscript(this.projectId()) : meetings.chooseRecording(this.projectId()));
      if (visit === this.visit) this.importing.set(chosen && { kind, chosen });
    } catch (error) {
      if (visit === this.visit) this.error.set(errorMessage(error));
    }
  }

  protected async closeImport(): Promise<void> {
    this.importing.set(null);
    await this.refresh(this.projectId());
  }

  protected async imported({ meetings, warning }: ImportedTranscript): Promise<void> {
    const projectId = this.projectId();
    this.importing.set(null);
    if (meetings.length) this.meetings.set(meetings);
    if (warning) this.nav.keepImportWarning(projectId, warning);
    await this.refreshKeeping(projectId);
    this.stopped.emit();
  }

  /** Do clique em "Nova gravação" (ou num modo do convite): abre as fontes com as preferências da última vez. */
  protected async prepare(chosen?: MeetingMode): Promise<void> {
    this.error.set(null);
    const visit = this.visit;
    const prefs = await this.api.meetings.prefs();
    if (visit !== this.visit) return;
    const mode = chosen ?? prefs.mode;
    this.mode.set(mode);
    this.micId.set(prefs.micId);
    this.headphones.set(prefs.headphones);
    await this.rec.open(prefs.micId, mode);
    // Os nomes dos microfones só vêm depois da permissão.
    this.mics.set(await this.rec.microphones());
  }

  protected async setMode(mode: MeetingMode): Promise<void> {
    if (this.rec.starting()) return;
    const before = this.mode();
    this.mode.set(mode);
    // O loopback só abre se o modo pede e não estava aberto; o contrário só desliga a trilha.
    if ((before === 'presencial') !== (mode === 'presencial')) await this.rec.open(this.micId(), mode);
  }

  /** Setas nas opções, como em qualquer grupo de rádio. */
  protected stepMode(event: KeyboardEvent): void {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    if (!step || this.rec.starting()) return;
    event.preventDefault();
    const next = (MODES.findIndex((m) => m.id === this.mode()) + step + MODES.length) % MODES.length;
    ((event.currentTarget as HTMLElement).children[next] as HTMLElement).focus();
    void this.setMode(MODES[next]!.id);
  }

  protected async setMic(id: string): Promise<void> {
    this.micId.set(id || null);
    await this.rec.open(this.micId(), this.mode());
    this.mics.set(await this.rec.microphones());
  }

  protected async cancel(): Promise<void> {
    await this.rec.close();
    this.focusNext();
  }

  protected async start(): Promise<void> {
    const mode = this.mode();
    const headphones = mode !== 'presencial' && this.headphones();
    const micLabel = this.mics().find((m) => m.deviceId === this.micId())?.label ?? 'Padrão do Windows';
    // Sem esperar as preferências: até a gravação começar, sair da tela fecharia o áudio.
    const started = this.rec.start(this.projectId(), mode, headphones, micLabel);
    const saved = this.api.meetings.prefs({ mode, micId: this.micId(), headphones: this.headphones() }).catch((error: unknown) => {
      this.error.set(`Não deu para guardar estas escolhas para a próxima gravação: ${errorMessage(error)}`);
    });
    await Promise.all([started, saved]);
  }

  protected addNote(field: HTMLInputElement): void {
    this.rec.addNote(field.value);
    field.value = '';
  }

  protected async stop(): Promise<void> {
    await this.rec.stop();
  }

  /** Vale para o Parar daqui e o da mini janela. */
  private async afterStop(projectId: string): Promise<void> {
    if (projectId !== this.projectId()) return;
    const visit = this.visit;
    await this.refresh(projectId);
    if (visit === this.visit) this.stopped.emit();
  }

  protected openMini(): void {
    void this.api.mini.open();
  }

  protected async transcribe(meeting: MeetingSummary): Promise<void> {
    this.error.set(null);
    await this.refresh(this.projectId(), { transcribeId: meeting.id });
  }

  protected async deleteAudio(meeting: MeetingSummary): Promise<void> {
    const visit = this.visit;
    const projectId = this.projectId();
    const title = `Apagar o áudio da reunião de ${meetingName(meeting.id)}?`;
    if (!(await this.confirm.ask({ title, text: 'As notas e a transcrição continuam.', action: 'Apagar áudio', danger: true }))) return;
    try {
      await this.api.meetings.deleteAudio(projectId, meeting.id);
      if (visit !== this.visit) return;
      await this.refresh(this.projectId());
      // Sem áudio, o botão de ações que tinha o foco some da linha.
      requestAnimationFrame(() => {
        if (document.activeElement !== document.body) return;
        // Duas buscas: numa lista de seletores viria o primeiro da página, que é "Nova gravação".
        const find = (selector: string) => this.host.nativeElement.querySelector<HTMLElement>(selector);
        (find(`[data-meeting="${meeting.id}"]:enabled`) ?? find('[data-testid="new-recording"]'))?.focus();
      });
    } catch (error) {
      if (visit === this.visit) this.error.set(errorMessage(error));
    }
  }
}
