import {
  afterNextRender,
  ChangeDetectorRef,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  Injector,
  input,
  linkedSignal,
  output,
  signal,
  untracked,
  viewChild,
  viewChildren,
} from '@angular/core';
import {
  type LineDraft,
  meetingAudioUrl,
  type MeetingNote,
  type MeetingSummary,
  type TranscriptLine,
  type TranscriptSpeaker,
  type TranscriptSpeakerInfo,
} from '../../../shared/contracts';
import { changedTerm, linesToReplace, tidyLine } from '../../../shared/replace-words';
import { click } from '../core/last-click';
import { LINTEL_API } from '../core/api';
import { Appearance } from '../core/appearance';
import { Confirm } from '../core/confirm';
import { errorMessage, formatDate } from '../core/format';
import { icons } from '../core/icons';
import { Workspace } from '../core/workspace';
import { lineAt } from './line-at';
import { LineDrafts } from './line-drafts';
import { MeetingNav, type MeetingReading } from './meeting-nav';
import { clock } from './recorder';
import { ReplaceWordsDialog, type ReplaceStart, type Replacement } from './replace-words-dialog';
import { keepPlace, Reveal, scrollBox } from './reveal';

const MODE_LABEL = { online: 'Online', presencial: 'Presencial', hibrida: 'Híbrida' } as const;
const RATES = [1, 1.25, 1.5, 2];
const SKIP_SEC = 5;
/** Até aqui a espera pelo som não aparece: um aviso que pisca a cada pulo atrapalha mais do que informa. */
const SLOW_MS = 400;
const AUDIO_FAILED = 'Não deu para tocar o áudio desta reunião.';
/** Largura de cada barra da onda com o vão, em px: a onda mostra quantas cabem. */
const BAR_PX = 4;
/** Turnos desenhados por quadro depois que a transcrição abre. */
const DRAW_BATCH = 100;

/** Um turno: falas seguidas do mesmo falante, lidas como um parágrafo. Uma nota no meio corta o turno. */
type Item =
  | { kind: 'turno'; speaker: TranscriptSpeaker; start: number; falas: { line: TranscriptLine; index: number }[] }
  | { kind: 'nota'; note: MeetingNote };

interface Loaded {
  key: string;
  /** O pedido que leu o arquivo. */
  seq: number;
  meeting: MeetingSummary;
  lines: TranscriptLine[];
  notes: MeetingNote[];
  speakers: TranscriptSpeakerInfo[];
}

/** Uma linha do painel de nomes: o falante e a primeira coisa que ele disse, para lembrar quem é. */
interface NameRow {
  speaker: TranscriptSpeakerInfo;
  first: TranscriptLine | null;
  /** Na faixa de dúvida (ou vindo da apresentação), o nome é perguntado em vez de vir preenchido. */
  ask: string | null;
}

/**
 * A reunião para ler e ouvir, no painel do artefato: as falas em turnos, as notas do usuário no
 * tempo em que foram escritas e a faixa de reprodução presa no rodapé. Clicar numa fala toca
 * dali; aberta por um trecho citado (`MeetingNav`), marca a fala em `mark` e toca. O `<audio>`
 * fica só na memória.
 */
@Component({
  selector: 'app-transcript-view',
  imports: [ReplaceWordsDialog],
  host: {
    'data-testid': 'transcript',
    tabindex: '-1',
    '[attr.data-state]': "broken() ? 'erro' : !playing() ? 'parado' : loading() ? 'carregando' : 'tocando'",
    '[attr.data-time]': 'time().toFixed(2)',
    '[attr.data-cited]': 'cited()',
  },
  template: `
    <header class="topo">
      <button class="btn btn-ghost voltar" data-testid="transcript-back" (click)="nav.close()">
        <svg viewBox="0 0 24 24"><path [attr.d]="icons.arrowLeft" /></svg>
        Voltar
      </button>
      @if (data(); as d) {
        <h2 class="titulo">{{ title(d.meeting) }}</h2>
        <p class="meta">
          <span class="mono">{{ clock(d.meeting.durationSec) }}</span> · {{ modeLabel[d.meeting.mode] }} · {{ speakers() }}
          @if (d.notes.length) {
            · {{ d.notes.length }} {{ d.notes.length === 1 ? 'nota' : 'notas' }}
          }
        </p>
        @if (d.lines.length && !readOnly()) {
          <button
            class="btn trocar"
            data-testid="replace-open"
            [disabled]="saving() || unsaved()"
            [title]="unsaved() ? 'Salve ou cancele o que está editando' : 'Trocar uma palavra em todas as falas'"
            (click)="openReplace({ term: '', replacement: '', skip: null })"
          >
            <svg viewBox="0 0 24 24"><path [attr.d]="icons.pencil" /></svg>
            Trocar palavra
          </button>
        }
      }
    </header>

    @if (failure(); as text) {
      <div class="falha" role="alert">
        <p>Não deu para ler a transcrição. {{ text }}</p>
        <button class="btn" data-testid="transcript-retry" [disabled]="retryBlocked()" [title]="retryBlocked() ? 'Salve ou cancele o que está editando' : ''" (click)="retry()">Tentar de novo</button>
      </div>
    }

    @for (o of orphans(); track o.id) {
      <section class="orfao" data-testid="draft-orphan" aria-label="Correção não salva">
        <p class="caption">
          Correção não salva da fala de <span class="mono">{{ clock(o.from.start) }}</span>{{ o.speaker !== o.from.speaker && labels().get(o.speaker) ? ', para ' + labels().get(o.speaker) : '' }}.
          {{ data() ? 'A fala mudou desde então, e por isso o texto não voltou para ela.' : 'A transcrição não abriu.' }}
        </p>
        <p class="orfao-texto">{{ o.text }}</p>
        <div class="corrigir-acoes">
          <button class="btn" data-testid="draft-copy" (click)="copyOrphan(o)">{{ copied() === o.id ? 'Copiado' : 'Copiar texto' }}</button>
          <button class="btn btn-ghost" data-testid="draft-discard" (click)="discardOrphan(o)">Descartar</button>
        </div>
      </section>
    }

    @if (data(); as d) {
      @if (hasAudio()) {
        <div class="faixa">
          <button
            class="tocar"
            data-testid="transcript-play"
            [attr.aria-label]="playing() ? 'Pausar' : 'Tocar'"
            [attr.title]="playing() ? 'Pausar' : 'Tocar'"
            (click)="toggle()"
          >
            <svg class="icon" viewBox="0 0 24 24"><path [attr.d]="playing() ? icons.pause : icons.play" /></svg>
          </button>
          <div
            #onda
            class="onda"
            role="slider"
            tabindex="0"
            data-testid="transcript-wave"
            aria-label="Posição no áudio"
            aria-valuemin="0"
            [attr.aria-valuemax]="duration()"
            [attr.aria-valuenow]="time()"
            [attr.aria-valuetext]="position()"
            (pointerdown)="grab($event)"
            (pointermove)="drag($event)"
            (pointerup)="release($event)"
            (pointercancel)="release($event)"
            (keydown)="key($event)"
          >
            @for (bar of shown(); track $index) {
              <i [style.height.%]="10 + bar * 90" [class.tocada]="$index < playedBars()"></i>
            }
            <span class="cabeca" [style.left.%]="progress() * 100"></span>
          </div>
          <span class="mono relogio">{{ broken() ? 'Áudio falhou' : slow() ? 'Carregando…' : clock(time()) + ' / ' + clock(duration()) }}</span>
          <button class="velocidade mono" data-testid="transcript-speed" title="Velocidade" (click)="nextRate()">{{ rateLabel() }}</button>
          <span class="so-leitor" role="status" data-testid="transcript-announce">{{ slow() ? 'Carregando o áudio' : '' }}</span>
        </div>
      } @else {
        <p class="caption sem-audio">{{ d.meeting.importedFrom === 'vtt' ? 'Transcrição importada: esta reunião não tem áudio.' : d.meeting.example ? 'Esta reunião de exemplo não tem áudio.' : 'O áudio desta reunião não está neste computador (foi apagado ou ficou em outra máquina): não dá para ouvir as falas.' }}</p>
      }
    }

    @if (nameRows(); as rows) {
      <section class="nomes" data-testid="speaker-names" aria-labelledby="nomes-titulo">
        <p class="nomes-titulo" id="nomes-titulo">Quem falou?</p>
        <p class="caption nomes-dica">O nome entra na transcrição. A voz fica só neste computador, para sugerir o nome na próxima reunião.</p>
        @for (row of rows; track row.speaker.id) {
          <div class="nome-linha">
            <button
              class="btn btn-ghost ouvir"
              [disabled]="!hasAudio() || !row.first"
              [title]="'Ouvir ' + row.speaker.label"
              [attr.aria-label]="'Ouvir ' + row.speaker.label"
              (click)="row.first && playFrom(row.first)"
            >
              <svg viewBox="0 0 24 24"><path [attr.d]="icons.play" /></svg>
            </button>
            <div class="nome-campo">
              <input
                #nomeInput
                class="input"
                data-testid="speaker-name"
                maxlength="80"
                [attr.data-speaker]="row.speaker.id"
                [attr.aria-label]="'Nome de ' + row.speaker.label"
                [placeholder]="defaultLabel(row.speaker)"
                [value]="drafts()[row.speaker.id] ?? ''"
                [readOnly]="saving()"
                (input)="setDraft(row.speaker.id, $any($event.target).value)"
                (keydown.enter)="saveNames()"
              />
              @if (row.first) {
                <span class="caption primeira">
                  <span class="mono">{{ clock(row.first.start) }}</span> {{ excerpt(row.first.text) }}
                </span>
              }
            </div>
            @if (row.ask && !drafts()[row.speaker.id]) {
              <button
                class="btn btn-ghost sugestao"
                data-testid="speaker-suggestion"
                [disabled]="saving()"
                [title]="row.speaker.suggestion?.source === 'voz' ? 'A voz parece a de ' + row.ask : row.ask + ' se apresentou assim'"
                (click)="setDraft(row.speaker.id, row.ask)"
              >
                {{ row.ask }}?
              </button>
            }
          </div>
        }
        <div class="nomes-acoes">
          <button class="btn btn-ghost" (click)="closeNames()">Agora não</button>
          <button class="btn btn-primary" data-testid="save-speaker-names" [disabled]="saving()" (click)="saveNames()">{{ saving() ? 'Salvando…' : 'Salvar nomes' }}</button>
        </div>
      </section>
    }

    @if (data(); as d) {
      <div class="corpo">
        @for (item of items(); track $index) {
          @if (item.kind === 'nota') {
            <button class="nota" data-testid="transcript-note" [disabled]="!hasAudio()" (click)="playAt(item.note.at)">
              <span class="nota-topo">
                <svg class="icon" viewBox="0 0 24 24"><path [attr.d]="icons.pencil" /></svg>
                Sua nota
                <span class="mono tempo">{{ clock(item.note.at) }}</span>
              </span>
              <span class="nota-texto">{{ item.note.text }}</span>
            </button>
          } @else {
            <section class="turno" [class.adiado]="$index >= drawn()" [class.tocando]="isCurrentTurn(item)">
              <p class="turno-topo">
                @if (!readOnly() && nameable().has(item.speaker)) {
                  <button class="falante falante-btn" title="Dar nome" (click)="openNames(item.speaker)">{{ labels().get(item.speaker) }}</button>
                } @else {
                  <span class="falante">{{ labels().get(item.speaker) }}</span>
                }
                <button class="mono tempo" [disabled]="!hasAudio()" [title]="'Tocar de ' + clock(item.start)" (click)="playAt(item.start)">
                  {{ clock(item.start) }}
                </button>
              </p>
              <div class="texto">
                @for (f of item.falas; track f.index) {
                  @if (editing(); as e) {
                    @if (e.index === f.index) {
                      <form class="corrigir" data-testid="line-editor" (submit)="$event.preventDefault(); saveLine()" (keydown.escape)="$event.preventDefault(); cancelEditor()">
                        @if (e.restored) {
                          <p class="caption" data-testid="draft-restored" role="status">Não salvo. É o que você digitava quando o Lintel fechou.</p>
                        }
                        <textarea
                          #correcao
                          class="input"
                          data-testid="line-text"
                          aria-label="Texto da fala"
                          [readOnly]="saving()"
                          rows="3"
                          maxlength="5000"
                          [value]="e.text"
                          (input)="editLine({ text: $any($event.target).value })"
                          (keydown.enter)="$event.preventDefault(); saveLine()"
                        ></textarea>
                        <div class="corrigir-acoes">
                          <button type="button" class="btn btn-ghost icone" title="Ouvir a fala" aria-label="Ouvir a fala" [disabled]="!hasAudio()" (click)="playFrom(f.line)">
                            <svg viewBox="0 0 24 24"><path [attr.d]="icons.play" /></svg>
                          </button>
                          <select class="input quem" data-testid="line-speaker" aria-label="Quem falou" [disabled]="saving()" (change)="editLine({ speaker: $any($event.target).value })">
                            @for (s of speakerOptions(); track s.id) {
                              <option [value]="s.id" [selected]="s.id === e.speaker">{{ s.label }}</option>
                            }
                          </select>
                          @if (f.line.original; as original) {
                            <button type="button" class="btn btn-ghost" data-testid="line-restore" [title]="'O modelo escreveu: ' + original.text" [disabled]="saving()" (click)="editLine(original); saveLine(false)">
                              Voltar ao original
                            </button>
                          }
                          <span class="folga"></span>
                          <button type="button" class="btn btn-ghost" (click)="cancelEditor()">Cancelar</button>
                          <button type="submit" class="btn btn-primary" data-testid="line-save" [disabled]="saving() || !e.text.trim()">{{ saving() ? 'Salvando…' : 'Salvar' }}</button>
                        </div>
                      </form>
                    }
                  }
                  <span class="trecho" [hidden]="editing()?.index === f.index"><span
                    #fala
                    class="fala"
                    data-testid="transcript-line"
                    [attr.role]="hasAudio() ? 'button' : null"
                    [attr.tabindex]="hasAudio() ? 0 : null"
                    [attr.data-index]="f.index"
                    [attr.title]="lineTitle(f.line)"
                    [class.atual]="f.index === current()"
                    [class.citada]="f.index === cited()"
                    [class.corrigida]="f.line.original"
                    (click)="playFrom(f.line)"
                    (keydown.enter)="playFrom(f.line)"
                    >@if (f.index === current() && f.line.words.length) {
                      @for (w of f.line.words; track $index) {
                        <span class="palavra" [class.dita]="w.start <= time()">{{ $index ? w.text : w.text.trimStart() }}</span>
                      }
                    } @else {<ng-container>{{ f.line.text }}</ng-container>}</span
                  >@if (!readOnly()) {<span class="lapis"
                    ><button class="btn btn-ghost icone" data-testid="line-edit" title="Corrigir a fala" aria-label="Corrigir a fala" [disabled]="saving()" (click)="openEditor(f.index)">
                      <svg viewBox="0 0 24 24"><path [attr.d]="icons.pencil" /></svg></button></span>}</span
                  >{{ ' ' }}
                }
              </div>
            </section>
          }
        } @empty {
          <p class="caption vazio">{{ emptyLabel(d.meeting) }}</p>
        }
      </div>

      @if (offer(); as o) {
        <div class="oferta" data-testid="replace-offer" role="status">
          <span>Trocar “{{ o.term }}” por “{{ o.replacement }}” em mais {{ o.count === 1 ? '1 fala' : o.count + ' falas' }}?</span>
          <button class="btn btn-ghost" (click)="offered.set(null)">Agora não</button>
          <button class="btn" data-testid="replace-offer-open" [disabled]="saving() || unsaved()" (click)="openReplace(o)">Ver falas</button>
        </div>
      }

      @if (replacing(); as r) {
        @if (r.key === d.key) {
          <app-replace-words-dialog
            [lines]="d.lines"
            [labels]="labels()"
            [start]="r"
            [busy]="saving()"
            [error]="replaceError()"
            (confirmed)="replaceEverywhere($event)"
            (closed)="closeReplace()"
            (typed)="replaceTyped.set($event)"
          />
        }
      }

    }
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      min-height: 100%;
    }
    .topo {
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto;
      /* Denso: "Trocar palavra" sobe para a linha do título. */
      grid-auto-flow: dense;
      align-items: center;
      column-gap: var(--space-3);
      padding-bottom: var(--space-4);
    }
    .titulo,
    .meta {
      grid-column: 1;
    }
    .trocar {
      grid-column: 2;
      grid-row: span 2;
    }
    .oferta {
      position: sticky;
      bottom: 0;
      z-index: 2;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--space-2);
      margin-bottom: var(--space-2);
      padding: var(--space-2) var(--space-3);
      border: 1px solid var(--border);
      border-radius: var(--radius-lg);
      background: var(--raised);
      box-shadow: var(--shadow-low);
    }
    .oferta span {
      flex: 1;
      min-width: 160px;
    }
    .orfao {
      display: flex;
      flex-direction: column;
      gap: var(--space-2);
      margin-bottom: var(--space-3);
      padding: var(--space-3);
      border: 1px solid var(--border);
      border-radius: var(--radius-lg);
      background: var(--raised);
    }
    .orfao p,
    .corrigir p {
      margin: 0;
    }
    .orfao-texto {
      overflow-wrap: anywhere;
      white-space: pre-wrap;
      user-select: text;
    }
    .voltar {
      grid-column: 1 / -1;
      justify-self: start;
      margin: 0 0 var(--space-3) calc(var(--space-2) * -1);
    }
    .titulo {
      margin: 0 0 2px;
      font: 600 24px/30px var(--font-sans);
      letter-spacing: -0.02em;
      color: var(--text);
    }
    .meta {
      margin: 0;
      font: 400 12px/16px var(--font-sans);
      color: var(--text-subtle);
    }
    .meta .mono {
      font-size: 11px;
    }
    .corpo {
      flex: 1;
      display: flex;
      flex-direction: column;
      gap: var(--space-4);
      padding: var(--space-4) 0 var(--space-6);
      container-type: inline-size;
    }
    /* Só ao abrir: o turno fora da vista espera a vez de ser desenhado (2 h são mais de mil; ver drawn).
       Se a regra ficasse, o leitor de tela ligado depois não veria essas falas. Vai no turno, e não na
       fala: content-visibility não age em caixa inline. A margem deixa o lápis e o anel de foco saírem dele. */
    .turno.adiado {
      content-visibility: auto;
      contain-intrinsic-block-size: auto 48px;
      overflow-clip-margin: var(--space-6);
    }
    .turno-topo {
      display: flex;
      align-items: baseline;
      gap: var(--space-2);
      margin: 0 0 2px;
    }
    /* Com largura, quem falou e quando ficam na margem e o texto corre numa coluna só. */
    @container (min-width: 520px) {
      .turno {
        display: grid;
        grid-template-columns: 112px minmax(0, 1fr);
      }
      .turno-topo {
        flex-direction: column;
        align-items: flex-start;
        gap: 0;
        padding-right: var(--space-3);
        overflow-wrap: anywhere;
      }
      /* A folga do botão fica para fora: a hora alinha com o nome. */
      .turno-topo .tempo {
        margin-left: calc(var(--space-1) * -1);
      }
    }
    .falante {
      font: 600 14px/21px var(--font-sans);
      color: var(--text);
    }
    .falante-btn {
      padding: 0;
      border: 0;
      background: transparent;
      cursor: pointer;
    }
    .falante-btn:hover {
      text-decoration: underline;
      text-decoration-color: var(--border-strong);
      text-underline-offset: 3px;
    }
    .nomes {
      display: flex;
      flex-direction: column;
      gap: var(--space-2);
      margin-top: var(--space-4);
      padding: var(--space-3) var(--space-4) var(--space-4);
      border: 1px solid var(--hair);
      border-radius: var(--radius-lg);
      background: var(--canvas);
    }
    .nomes-titulo {
      margin: 0;
      font: 600 14px/21px var(--font-sans);
      color: var(--text);
    }
    .nomes-dica {
      margin: 0 0 var(--space-1);
    }
    .nome-linha {
      display: flex;
      align-items: flex-start;
      gap: var(--space-2);
    }
    .ouvir {
      margin-top: 2px;
    }
    .nome-campo {
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;
      gap: 2px;
    }
    .primeira {
      overflow: hidden;
      white-space: nowrap;
      text-overflow: ellipsis;
    }
    .primeira .mono {
      font-size: 11px;
    }
    .sugestao {
      height: 32px;
    }
    .nomes-acoes {
      display: flex;
      justify-content: flex-end;
      gap: var(--space-2);
      margin-top: var(--space-1);
    }
    .tempo {
      padding: 0 var(--space-1);
      border: 0;
      border-radius: var(--radius-sm);
      background: transparent;
      color: var(--text-subtle);
      font: 500 12px/18px var(--font-mono);
      font-variant-numeric: tabular-nums;
      cursor: pointer;
    }
    .tempo:hover:not(:disabled) {
      --text-subtle: var(--text-muted);
      background: var(--hover);
      color: var(--text);
    }
    .tempo:disabled {
      cursor: default;
    }
    .texto {
      margin: 0;
      font: 400 14px/23px var(--font-sans);
      color: var(--text);
      text-wrap: pretty;
    }
    .fala {
      padding: 1px 2px;
      margin: 0 -2px;
      border-radius: var(--radius-sm);
      box-decoration-break: clone;
      -webkit-box-decoration-break: clone;
      scroll-margin: 96px 0 88px;
      transition: background var(--motion-fast) var(--motion-easing);
    }
    .fala[role='button'] {
      cursor: pointer;
    }
    .fala[role='button']:hover,
    .fala.atual {
      --text-subtle: var(--text-muted);
      background: var(--hover);
    }
    .fala.citada {
      background: var(--mark);
      color: var(--mark-ink);
    }
    .fala.atual .palavra {
      color: var(--text-muted);
      transition: color var(--motion-fast) linear;
    }
    .fala.atual .palavra.dita {
      color: inherit;
    }
    .fala.citada.atual .palavra {
      color: color-mix(in srgb, var(--mark-ink) 55%, transparent);
    }
    .fala.citada.atual .palavra.dita {
      color: var(--mark-ink);
    }
    .fala.corrigida {
      text-decoration: underline dotted var(--text-subtle);
      text-underline-offset: 4px;
    }
    .trecho[hidden] {
      display: none;
    }
    /* O lápis não ocupa largura: aparecer não pode empurrar o texto que a pessoa está lendo. */
    .lapis {
      position: relative;
      display: inline-block;
      width: 0;
      height: 0;
    }
    .lapis .btn {
      position: absolute;
      bottom: -8px;
      left: 0;
      z-index: 1;
      width: 26px;
      height: 26px;
      border-color: var(--hair);
      background: var(--raised);
      opacity: 0;
      pointer-events: none;
    }
    .trecho:hover .lapis .btn,
    .lapis .btn:focus-visible {
      opacity: 1;
      pointer-events: auto;
    }
    .corrigir {
      display: flex;
      flex-direction: column;
      gap: var(--space-2);
      margin: var(--space-2) 0;
    }
    .corrigir textarea {
      height: auto;
      padding: var(--space-2) var(--space-3);
      font: 400 14px/21px var(--font-sans);
      resize: vertical;
    }
    .corrigir-acoes {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--space-2);
    }
    .quem {
      width: auto;
      max-width: 200px;
    }
    .folga {
      flex: 1;
    }
    .nota {
      display: flex;
      flex-direction: column;
      gap: 2px;
      padding: var(--space-2) var(--space-3);
      border: 1px solid var(--hair);
      border-radius: var(--radius-md);
      background: var(--canvas);
      color: var(--text);
      font: var(--font-body);
      text-align: left;
      cursor: pointer;
      transition: border-color var(--motion-fast) var(--motion-easing);
    }
    .nota:hover:not(:disabled) {
      border-color: var(--border-strong);
    }
    .nota:disabled {
      cursor: default;
    }
    .nota-topo {
      display: flex;
      align-items: center;
      gap: var(--space-1);
      font: var(--font-caption);
      color: var(--text-subtle);
    }
    .nota-topo .icon {
      width: 14px;
      height: 14px;
    }
    .nota-topo .tempo {
      padding: 0;
      font-size: 11px;
    }
    .falha {
      padding: var(--space-4) var(--space-6);
      color: var(--danger);
      overflow-wrap: anywhere;
    }
    .vazio {
      margin: 0;
    }
    .faixa {
      position: sticky;
      top: 0;
      z-index: 1;
      display: flex;
      align-items: center;
      gap: var(--space-3);
      flex: none;
      height: 52px;
      padding: 0 var(--space-3);
      border: 1px solid var(--hair);
      border-radius: var(--radius-lg);
      background: var(--raised);
      box-shadow: var(--shadow-low), 0 16px 24px -4px var(--surface);
    }
    .so-leitor {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
      white-space: nowrap;
    }
    .tocar {
      flex: none;
      display: grid;
      place-items: center;
      width: 30px;
      height: 30px;
      border: 0;
      border-radius: 50%;
      background: var(--accent);
      color: var(--on-accent);
      cursor: pointer;
      transition: background var(--motion-fast) var(--motion-easing);
    }
    .tocar:hover {
      background: var(--accent-hover);
    }
    .tocar .icon {
      width: 14px;
      height: 14px;
      fill: currentColor;
      stroke: none;
    }
    .onda {
      position: relative;
      flex: 1;
      min-width: 0;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 2px;
      height: 24px;
      border-radius: var(--radius-sm);
      cursor: pointer;
      touch-action: none;
    }
    .onda i {
      flex: 1;
      min-width: 1px;
      max-width: 3px;
      border-radius: 1px;
      background: var(--border-strong);
      opacity: 0.45;
      transition:
        background var(--motion-fast) linear,
        opacity var(--motion-fast) linear;
    }
    .onda i.tocada {
      background: var(--text);
      opacity: 1;
    }
    .cabeca {
      position: absolute;
      top: -3px;
      bottom: -3px;
      width: 2px;
      margin-left: -1px;
      border-radius: 1px;
      background: var(--accent);
      pointer-events: none;
    }
    .relogio {
      flex: none;
      /* "00:00 / 00:00": trocar o tempo por "Carregando…" não mexe na onda. */
      min-width: 13ch;
      text-align: right;
      color: var(--text-subtle);
      font: 500 12px/16px var(--font-mono);
      font-variant-numeric: tabular-nums;
    }
    .velocidade {
      flex: none;
      min-width: 44px;
      height: 24px;
      padding: 0 var(--space-2);
      border: 1px solid var(--border);
      border-radius: var(--radius-md);
      background: transparent;
      color: var(--text-muted);
      font: 500 12px/16px var(--font-mono);
      cursor: pointer;
    }
    .velocidade:hover {
      background: var(--hover);
      color: var(--text);
    }
    .sem-audio {
      margin: 0;
      padding: var(--space-3) 0;
      border-block: 1px solid var(--hair);
    }
    @media (prefers-reduced-motion: reduce) {
      .fala,
      .fala.atual .palavra,
      .onda i,
      .nota {
        transition: none;
      }
    }
  `,
})
export class TranscriptView {
  private readonly api = inject(LINTEL_API);
  private readonly ws = inject(Workspace);
  private readonly appearance = inject(Appearance);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly changes = inject(ChangeDetectorRef);
  protected readonly nav = inject(MeetingNav);
  private readonly confirm = inject(Confirm);
  private readonly injector = inject(Injector);
  private readonly lineDrafts = inject(LineDrafts);
  protected readonly icons = icons;
  protected readonly clock = clock;
  protected readonly modeLabel = MODE_LABEL;

  /** A reunião lida, quando bate com a pedida em `nav.reading`. */
  private readonly loaded = signal<Loaded | null>(null);
  protected readonly data = computed(() => {
    const reading = this.nav.reading();
    const loaded = this.loaded();
    return reading && loaded?.key === keyOf(reading.projectId, reading.meetingId) ? loaded : null;
  });
  /** A falha fica aqui: o aviso do app é apagado pela próxima ação. Só vale para o pedido que falhou. */
  private readonly failed = signal<{ seq: number; message: string } | null>(null);
  protected readonly failure = computed(() => {
    const failed = this.failed();
    return failed && failed.seq === this.nav.reading()?.seq ? failed.message : null;
  });
  protected readonly hasAudio = computed(() => (this.data()?.meeting.audio.length ?? 0) > 0);
  protected readonly items = computed(() => itemsOf(this.data()?.lines ?? [], this.data()?.notes ?? []));
  /** Muda também quando as falas chegam a uma reunião aberta vazia: elas entram em lotes como ao abrir. */
  private readonly openKey = computed(() => {
    const d = this.data();
    return d && `${d.lines.length > 0}\n${d.key}`;
  });
  /** Turnos que já não esperam para ser desenhados: zero ao abrir, todos pouco depois. */
  protected readonly drawn = linkedSignal({ source: this.openKey, computation: () => 0 });
  protected readonly labels = computed(() => new Map((this.data()?.speakers ?? []).map((s) => [s.id, s.label])));
  protected readonly nameable = computed(() => new Set((this.data()?.speakers ?? []).filter((s) => s.nameable).map((s) => s.id)));
  protected readonly speakers = computed(() => {
    const present = (this.data()?.speakers ?? []).map((s) => s.label);
    if (!present.length) return 'sem falas';
    return present.length === 1 ? present[0] : `${present.slice(0, -1).join(', ')} e ${present.at(-1)}`;
  });

  /** O painel de nomes: aberto pelo usuário, ou sozinho enquanto falta nome e ele não disse "agora não". */
  private readonly editingNames = signal(false);
  private readonly dismissed = signal<string | null>(null);
  protected readonly saving = signal(false);
  /** O que está nos campos; um nome certo pela voz já vem preenchido (ADR-0015). */
  private readonly savedNames = computed(() =>
    Object.fromEntries(
      (this.data()?.speakers ?? [])
        .filter((s) => s.nameable)
        .map((s) => [s.id, s.name ?? (s.suggestion?.sure ? s.suggestion.name : '')]),
    ),
  );
  /** O que foi digitado e não salvo sobrevive à transcrição mudar (uma fala corrigida, uma releitura). */
  protected readonly drafts = linkedSignal<{ key: string | undefined; saved: Record<string, string> }, Record<string, string>>({
    source: () => ({ key: this.data()?.key, saved: this.savedNames() }),
    computation: (now, before) => {
      const same = before?.source.key === now.key ? before : null;
      const kept = this.nav.typedNames.get(now.key ?? '');
      const typed = (id: string) => (same ? (same.value[id] !== same.source.saved[id] ? same.value[id] : undefined) : kept?.[id]);
      // Só quem ainda está na lista: o nome de quem saiu seria uma edição que ninguém vê.
      return Object.fromEntries(Object.entries(now.saved).map(([id, name]) => [id, typed(id) ?? name]));
    },
  });
  protected readonly nameRows = computed((): NameRow[] | null => {
    const d = this.data();
    const open = d?.speakers.filter((s) => s.nameable) ?? [];
    if (!d || !open.length || this.readOnly()) return null;
    const waiting = open.some((s) => !s.name) && this.dismissed() !== d.key;
    if (!this.editingNames() && !waiting) return null;
    return open.map((speaker) => ({
      speaker,
      first: d.lines.find((l) => l.speaker === speaker.id) ?? null,
      ask: speaker.suggestion && !speaker.suggestion.sure ? speaker.suggestion.name : null,
    }));
  });
  private readonly nameInputs = viewChildren<ElementRef<HTMLInputElement>>('nomeInput');

  /** A fala aberta para corrigir. `draft` é o rascunho dela no disco; `restored`, o texto que voltou de um. */
  protected readonly editing = signal<{ index: number; text: string; speaker: TranscriptSpeaker; draft?: string; restored?: boolean } | null>(null);
  /** Os rascunhos desta reunião que sobraram de outra vez. */
  private readonly recovered = computed(() => {
    const reading = this.nav.reading();
    if (!reading || this.readOnly()) return [];
    return this.lineDrafts.recovered().filter((r) => r.projectId === reading.projectId && r.meetingId === reading.meetingId);
  });
  /** Os que não têm mais a fala deles, ou cuja transcrição não abriu: dá para ler e copiar, nunca para aplicar. */
  protected readonly orphans = computed(() => {
    const d = this.data();
    if (!d) return this.failure() ? this.recovered() : [];
    return this.recovered().filter((r) => placeOf(d.lines, r) === null && !alreadySaved(d.lines, r));
  });
  /** A caixa de trocar palavra, aberta na reunião de `key`. */
  protected readonly replacing = signal<(ReplaceStart & { key: string }) | null>(null);
  /** A caixa aberta sem nada digitado não conta como edição. */
  protected readonly replaceTyped = signal(false);
  protected readonly replaceError = signal<string | null>(null);
  /** A troca de uma fala que dá para repetir nas outras. Só abre a caixa; quem troca é a pessoa. */
  protected readonly offered = signal<(ReplaceStart & { key: string }) | null>(null);
  protected readonly offer = computed(() => {
    const d = this.data();
    const offered = this.offered();
    if (!d || offered?.key !== d.key) return null;
    const texts = d.lines.map((l) => l.text);
    const count = linesToReplace(texts, offered.term, offered.replacement, false).filter((c) => c.line !== offered.skip).length;
    return count ? { ...offered, count } : null;
  });
  private readonly typedNames = computed(() => {
    const saved = this.savedNames();
    return this.nameRows() !== null && Object.entries(this.drafts()).some(([id, name]) => name !== saved[id]);
  });
  /** Uma fala em correção ou um nome digitado e não salvo: reler a transcrição os apagaria. */
  protected readonly unsaved = computed(() => this.editing() !== null || this.replacing() !== null || this.typedNames());
  /** O lápis aberto sem mudar nada não conta como edição. */
  private readonly lineChanged = computed(() => {
    const editing = this.editing();
    const line = editing && this.data()?.lines[editing.index];
    return editing !== null && (!line || editing.text !== line.text || editing.speaker !== line.speaker);
  });
  /** O que sair daqui perderia. */
  private readonly changed = computed(() => this.lineChanged() || (this.replacing() !== null && this.replaceTyped()) || this.typedNames());
  /** O salvamento em andamento: quem vai sair espera por ele. */
  private writing: Promise<unknown> = Promise.resolve();
  /** Só com a transcrição na tela: sem ela, não há onde salvar nem cancelar. */
  protected readonly retryBlocked = computed(() => this.data() !== null && this.unsaved());
  protected readonly speakerOptions = computed(() => {
    const d = this.data();
    const original = d?.lines[this.editing()?.index ?? -1]?.original?.speaker;
    const speakers = (d?.speakers ?? []).map(({ id, label }) => ({ id, label }));
    // Quem só tinha a fala que foi trocada já não está na lista, e precisa dar para voltar.
    return original && !speakers.some((s) => s.id === original) ? [...speakers, { id: original, label: 'Falante original' }] : speakers;
  });
  /** O rascunho copiado por último, para o botão dizer que deu certo. */
  protected readonly copied = signal<string | null>(null);
  private readonly lineInput = viewChild<ElementRef<HTMLTextAreaElement>>('correcao');

  /** Foi pedido para tocar. O som só está saindo quando `loading` acaba. */
  protected readonly playing = signal(false);
  protected readonly loading = signal(false);
  /** A espera já passou de `SLOW_MS`: a faixa diz que está carregando. */
  protected readonly slow = signal(false);
  /** Fica na faixa até tocar de novo: o aviso do app some na próxima releitura do projeto. */
  protected readonly broken = signal(false);
  protected readonly time = signal(0);
  private readonly audioDuration = signal(0);
  /** O valor da posição para o leitor de tela: sempre o tempo, para quem arrasta saber aonde vai, e o estado depois. */
  protected readonly position = computed(() => clock(this.time()) + (this.broken() ? ', o áudio falhou' : this.slow() ? ', carregando o áudio' : ''));
  protected readonly duration = computed(() => this.audioDuration() || (this.data()?.meeting.durationSec ?? 0));
  private readonly rate = signal(1);
  protected readonly rateLabel = computed(() => `${String(this.rate()).replace('.', ',')}×`);
  /** As 120 barras do main; a tela junta grupos vizinhos pelo pico para caber na largura. */
  private readonly bars = signal<number[]>([]);
  private readonly waveWidth = signal(0);
  protected readonly shown = computed(() => fitBars(this.bars(), Math.floor(this.waveWidth() / BAR_PX)));
  protected readonly progress = computed(() => (this.duration() ? Math.min(1, this.time() / this.duration()) : 0));
  protected readonly playedBars = computed(() => Math.round(this.progress() * this.shown().length));
  /** A fala que toca: a última que já começou, enquanto não acabou. */
  protected readonly current = computed(() => {
    const t = this.time();
    const lines = this.data()?.lines ?? [];
    for (let i = lines.length - 1; i >= 0; i--) if (t >= lines[i]!.start && t < lines[i]!.end) return i;
    return -1;
  });
  /** A fala do trecho citado, marcada em `mark` até abrir outra reunião. */
  protected readonly cited = signal<number | null>(null);

  private readonly falas = viewChildren<ElementRef<HTMLElement>>('fala');
  private readonly wave = viewChild<ElementRef<HTMLElement>>('onda');
  private audio: HTMLAudioElement | null = null;
  private frame = 0;
  /** Há dados para tocar daqui: o último evento foi `playing`, não `play` nem `waiting`. */
  private ready = false;
  private readonly reveal = new Reveal();
  private dragging = false;
  private resume = false;
  private handledSeq = 0;
  /** A leitura mais nova: a resposta de uma anterior não vale mais. */
  private turn = 0;
  /** A reunião que mudou no disco enquanto se editava: é relida quando a pessoa salva ou cancela. */
  private readonly owed = signal<string | null>(null);
  /** Falso quando ela está montada fora da vista (painel fechado, outra aba): o áudio não segue tocando. */
  readonly active = input(true);
  /** Na aba Fontes: lê e ouve, sem nada que grave. */
  readonly readOnly = input(false);
  readonly retried = output<void>();

  constructor() {
    effect(() => {
      if (!this.active()) this.audio?.pause();
    });
    // Lê a reunião pedida: a ficha (data, modo, se ainda tem áudio), as falas e as notas.
    effect(() => {
      const reading = this.nav.reading();
      if (!reading) return;
      const key = keyOf(reading.projectId, reading.meetingId);
      const open = untracked(this.loaded);
      // A fala que a busca achou não está na transcrição aberta: o arquivo mudou, e ela é lida de novo.
      if (open?.key === key && (reading.text === null || lineAt(open.lines, reading.at!, reading.text) !== null)) return;
      // Cada pedido relê uma vez só.
      if (open?.key === key && open.seq === reading.seq) return;
      // Quando a pessoa salva ou cancela, este efeito roda de novo e relê.
      if (open?.key === key && this.unsaved()) {
        untracked(() => this.ws.error.set('A transcrição mudou no disco. Salve ou cancele o que está editando para ver a fala.'));
        return;
      }
      untracked(() => {
        this.cited.set(null);
        void this.read(reading);
      });
    });

    effect(() => {
      const key = this.owed();
      if (!key || this.unsaved()) return;
      untracked(() => {
        this.owed.set(null);
        const reading = this.nav.reading();
        if (reading && keyOf(reading.projectId, reading.meetingId) === key) void this.read(reading);
      });
    });

    // Aberta a transcrição, a primeira pintura sai só com o que está à vista; o resto vem em partes.
    effect((onCleanup) => {
      if (this.openKey() === null) return;
      // O primeiro quadro é o da primeira pintura e só anota a rolagem; os lotes começam no seguinte.
      let top = NaN;
      const next = (): void => {
        const box = scrollBox(this.host.nativeElement);
        const now = box?.scrollTop ?? 0;
        // A pessoa está rolando: devolver a posição agora cortaria a rolagem dela. O lote espera parar.
        if (now !== top) {
          top = now;
          frame = requestAnimationFrame(next);
          return;
        }
        // Uma edição ainda por desenhar entra antes: o que ela move não é do lote.
        this.changes.detectChanges();
        const drawn = this.drawn() + DRAW_BATCH;
        const done = drawn >= this.items().length;
        keepPlace(this.host.nativeElement, box, () => {
          this.drawn.set(done ? Infinity : drawn);
          this.changes.detectChanges();
        });
        top = box?.scrollTop ?? 0;
        if (!done) frame = requestAnimationFrame(next);
      };
      let frame = requestAnimationFrame(next);
      onCleanup(() => cancelAnimationFrame(frame));
    });

    // O motor de áudio da reunião lida; troca de reunião ou apagar o áudio o desmonta.
    effect((onCleanup) => {
      const d = this.data();
      if (!d || !d.meeting.audio.length) return;
      const reading = untracked(this.nav.reading)!;
      const audio = new Audio(freshUrl(meetingAudioUrl(reading.projectId, reading.meetingId)));
      audio.preload = 'metadata';
      audio.playbackRate = untracked(this.rate);
      audio.addEventListener('loadedmetadata', () => this.audioDuration.set(Number.isFinite(audio.duration) ? audio.duration : 0));
      // `play` só diz que foi pedido para tocar, `waiting` é falta de dados e `playing` diz que eles chegaram.
      audio.addEventListener('play', () => this.startTicking());
      audio.addEventListener('waiting', () => this.wait());
      audio.addEventListener('playing', () => (this.ready = true));
      audio.addEventListener('pause', () => this.stopTicking());
      audio.addEventListener('ended', () => this.stopTicking());
      audio.addEventListener('timeupdate', () => this.follow(audio));
      audio.addEventListener('error', () => {
        // O erro não pausa o elemento: sem isto, o botão continuaria em "Pausar".
        audio.pause();
        this.stopTicking();
        this.broken.set(true);
        // O leitor de tela só lê um alerta que entra na página: o da falha anterior sai antes de este entrar.
        this.clearFailure();
        afterNextRender(() => {
          if (this.audio === audio && audio.error) this.ws.error.set(AUDIO_FAILED);
        }, { injector: this.injector });
      });
      this.audio = audio;
      let alive = true;
      this.api.meetings
        .waveform(reading.projectId, reading.meetingId)
        .then((bars) => alive && this.bars.set(bars))
        .catch((error: unknown) => this.ws.error.set(errorMessage(error)));
      onCleanup(() => {
        alive = false;
        this.stopTicking();
        audio.pause();
        audio.removeAttribute('src');
        audio.load();
        this.audio = null;
        this.broken.set(false);
        this.time.set(0);
        this.audioDuration.set(0);
        this.bars.set([]);
      });
    });

    effect((onCleanup) => {
      if (!this.playing() || !this.loading()) return;
      const timer = setTimeout(() => this.slow.set(true), SLOW_MS);
      onCleanup(() => {
        clearTimeout(timer);
        this.slow.set(false);
      });
    });

    // Faltou áudio no meio: o Chromium insiste por ~30 s antes de dizer que falhou. Se a trilha não existe mais,
    // pedir de novo por outra URL recomeça do zero, e aí ele desiste na primeira falha.
    effect((onCleanup) => {
      const reading = this.slow() ? untracked(this.nav.reading) : null;
      if (!reading) return;
      let alive = true;
      onCleanup(() => (alive = false));
      void this.api.meetings
        .summary(reading.projectId, reading.meetingId)
        .then((meeting) => meeting.audio.includes('mic'), () => false)
        .then((exists) => {
          if (!alive || exists || !this.audio) return;
          this.reload(this.audio);
          this.start();
        });
    });

    // Aberta por um trecho citado: marca a fala, rola até ela e toca dali.
    effect(() => {
      const reading = this.nav.reading();
      const d = this.data();
      const falas = this.falas();
      if (!reading || !d || reading.seq === this.handledSeq) return;
      if (d.lines.length && !falas.length) return;
      const index = reading.at === null ? null : lineAt(d.lines, reading.at, reading.text);
      // Ainda é a transcrição antiga: espera a releitura.
      if (reading.text !== null && index === null && d.seq !== reading.seq) return;
      this.handledSeq = reading.seq;
      if (reading.at === null) return;
      untracked(() => {
        this.cited.set(index);
        const line = index === null ? null : d.lines[index];
        this.seek(line ? line.start : reading.at!);
        const fala = falas.find((f) => f.nativeElement.dataset['index'] === String(index));
        if (fala) this.reveal.show(fala.nativeElement, 'center');
        if (reading.seq !== this.nav.played) this.start(reading.seq);
      });
    });

    effect((onCleanup) => {
      const wave = this.wave()?.nativeElement;
      if (!wave) return;
      const observer = new ResizeObserver(([entry]) => this.waveWidth.set(entry?.contentRect.width ?? 0));
      observer.observe(wave);
      onCleanup(() => observer.disconnect());
    });

    // O texto acompanha a fala que toca, sem roubar a rolagem de quem está parado lendo.
    effect(() => {
      const index = this.current();
      if (index < 0 || !untracked(this.playing)) return;
      const fala = untracked(this.falas).find((f) => f.nativeElement.dataset['index'] === String(index));
      if (fala) this.reveal.show(fala.nativeElement, 'nearest', !untracked(this.appearance.reducedMotion));
    });

    // O que sobrou de outra vez volta ao editor, um por vez, quando não há nada mais sendo editado.
    effect(() => {
      const d = this.data();
      const recovered = this.recovered();
      if (!d || !recovered.length || this.unsaved() || this.saving()) return;
      untracked(() => this.restore(d, recovered));
    });

    // O processo principal pergunta antes de fechar a janela. A cópia da aba Fontes nunca tem o que avisar.
    let told = false;
    const tell = (on: boolean) => {
      if (on === told) return;
      told = on;
      void this.api.app.setUnsaved(on);
    };
    effect(() => tell(this.data() !== null && this.changed()));

    const guard = (wanted: () => boolean) => this.discard(wanted);
    this.nav.guard = guard;
    this.ws.guard = guard;
    const reload = () => {
      const reading = this.nav.reading();
      if (reading) void this.read(reading);
    };
    this.nav.reload = reload;
    inject(DestroyRef).onDestroy(() => {
      tell(false);
      this.stopTicking();
      this.reveal.stop();
      if (this.nav.guard === guard) this.nav.guard = null;
      if (this.ws.guard === guard) this.ws.guard = null;
      if (this.nav.reload === reload) this.nav.reload = null;
    });
  }

  /** Antes de sair desta reunião: `true` se não há nada por salvar, ou a resposta de quem está editando. */
  private discard(wanted: () => boolean): true | Promise<boolean> {
    if (!this.data() || !this.changed()) {
      // A caixa vazia não volta aberta quando a reunião reabrir.
      this.replacing.set(null);
      return true;
    }
    // O que já foi enviado não dá para descartar; se a gravação falhar, o texto segue aqui e a pergunta vem.
    if (this.saving()) return this.writing.then(() => wanted() && this.discard(wanted));
    return this.askDiscard().then((yes) => {
      if (yes) {
        this.dropDraft();
        this.clearEdits();
        this.forgetTypedNames();
      }
      return yes;
    });
  }

  private askDiscard(): Promise<boolean> {
    return this.confirm.ask({ title: 'Descartar o que você está editando?', text: 'A mudança nesta transcrição ainda não foi salva.', action: 'Descartar', danger: true });
  }

  private restore(d: Loaded, recovered: LineDraft[]): void {
    for (const draft of recovered) {
      if (alreadySaved(d.lines, draft)) {
        // O app caiu entre salvar a fala e apagar o rascunho.
        void this.lineDrafts.drop(draft.id);
        continue;
      }
      const index = placeOf(d.lines, draft);
      if (index === null) continue;
      this.offered.set(null);
      this.editing.set({ index, text: draft.text, speaker: draft.speaker, draft: draft.id, restored: true });
      this.keepDraft();
      // Quem abriu um trecho citado quer ver o trecho.
      if (this.nav.reading()?.at === null)
        requestAnimationFrame(() => {
          this.lineInput()?.nativeElement.scrollIntoView({ block: 'center' });
          this.lineInput()?.nativeElement.focus({ preventScroll: true });
        });
      return;
    }
  }

  /** Guarda o que está no editor; de volta ao texto da fala, não há o que guardar. */
  private keepDraft(): void {
    const reading = this.nav.reading();
    const e = this.editing();
    const line = e && this.data()?.lines[e.index];
    if (!reading || !line || !e.draft) return;
    if (!this.lineChanged()) return this.dropDraft();
    const { projectId, meetingId } = reading;
    const { start, end, text, speaker } = line;
    this.lineDrafts.keep({ id: e.draft, projectId, meetingId, from: { start, end, text, speaker }, text: e.text, speaker: e.speaker });
  }

  private dropDraft(id = this.editing()?.draft): void {
    if (id) void this.lineDrafts.drop(id);
  }

  protected discardOrphan(draft: LineDraft): void {
    void this.lineDrafts.drop(draft.id);
  }

  protected copyOrphan(draft: LineDraft): void {
    void this.ws.run(async () => {
      await navigator.clipboard.writeText(draft.text);
      this.copied.set(draft.id);
    });
  }

  private clearEdits(): void {
    this.editingNames.set(false);
    this.editing.set(null);
    this.replacing.set(null);
    this.offered.set(null);
  }

  private forgetTypedNames(): void {
    this.nav.typedNames.delete(this.data()?.key ?? '');
    this.drafts.set(this.savedNames());
  }

  private async read(reading: MeetingReading): Promise<void> {
    const key = keyOf(reading.projectId, reading.meetingId);
    const turn = ++this.turn;
    const open = this.data();
    this.ws.error.set(null);
    this.failed.set(null);
    try {
      const data = await this.nav.load(reading, this.api.meetings);
      if (!data || turn !== this.turn) return;
      if (this.data()?.key === key) {
        // A pessoa pode ter começado a editar durante a leitura: o efeito relê quando ela terminar.
        if (this.unsaved()) return this.owed.set(key);
        // Ou salvado: o que foi lido pode ser de antes disso.
        if (this.data() !== open) return await this.read(reading);
      }
      this.clearEdits();
      this.loaded.set({ key, seq: reading.seq, ...data });
    } catch (error) {
      if (turn !== this.turn) return;
      this.failed.set({ seq: reading.seq, message: errorMessage(error) });
    }
  }

  protected retry(): void {
    const reading = this.nav.reading();
    if (!reading) return;
    // O botão some ao ser clicado: sem isto o foco sai do painel e o Esc não o fecha.
    this.host.nativeElement.querySelector<HTMLElement>('[data-testid="transcript-back"]')?.focus();
    this.retried.emit();
    void this.read(reading);
  }

  protected title(meeting: MeetingSummary): string {
    return `Reunião de ${formatDate(meeting.startedAt)}`;
  }

  protected emptyLabel(meeting: MeetingSummary): string {
    if (meeting.transcript?.state === 'pronta') return 'Nenhuma fala detectada nesta reunião.';
    return meeting.audio.length
      ? 'A transcrição ainda não saiu. O áudio já dá para ouvir aqui em cima.'
      : 'Esta reunião não tem transcrição.';
  }

  /** O rótulo sem o nome, como "Falante 2", para o campo vazio. */
  protected defaultLabel(speaker: TranscriptSpeakerInfo): string {
    if (!speaker.name) return speaker.label;
    const ids = this.data()?.speakers.filter((s) => s.nameable).map((s) => s.id) ?? [];
    return `Falante ${ids.indexOf(speaker.id) + 1}`;
  }

  protected excerpt(text: string): string {
    const words = text.trim().split(/\s+/);
    return words.length > 12 ? `${words.slice(0, 12).join(' ')}…` : words.join(' ');
  }

  protected setDraft(id: TranscriptSpeaker, value: string): void {
    // O que entrasse agora não iria no que já foi enviado.
    if (this.saving()) return;
    const { key } = this.data()!;
    this.drafts.update((all) => ({ ...all, [id]: value }));
    this.nav.typedNames.set(key, { ...this.nav.typedNames.get(key), [id]: value });
  }

  protected openNames(id: TranscriptSpeaker): void {
    this.editingNames.set(true);
    // O campo só existe depois do próximo desenho.
    requestAnimationFrame(() =>
      this.nameInputs()
        .find((i) => i.nativeElement.dataset['speaker'] === id)
        ?.nativeElement.focus(),
    );
  }

  protected closeNames(): void {
    // Desistir no meio do salvamento desiste também da saída que esperava por ele.
    if (this.saving()) click();
    this.editingNames.set(false);
    this.dismissed.set(this.data()?.key ?? null);
  }

  protected saveNames(): void {
    const reading = this.nav.reading();
    const d = this.data();
    if (!reading || !d || this.saving()) return;
    const drafts = this.drafts();
    const names = Object.fromEntries(
      d.speakers.filter((s) => s.nameable).map((s) => [s.id, drafts[s.id]?.trim() || null]),
    );
    this.saving.set(true);
    this.writing = this.ws
      .run(async () => {
        const transcript = await this.api.meetings.nameSpeakers({ projectId: reading.projectId, meetingId: reading.meetingId, names });
        // Quem já trocou de reunião não a perde para a resposta da anterior.
        if (this.data()?.key !== d.key) return;
        this.loaded.set({ ...d, ...transcript });
        this.forgetTypedNames();
        this.editingNames.set(false);
        this.dismissed.set(d.key);
      })
      .finally(() => this.saving.set(false));
  }

  protected lineTitle(line: TranscriptLine): string | null {
    const play = this.hasAudio() ? `Tocar de ${clock(line.start)}` : '';
    const fixed = line.original ? `Corrigida. O modelo escreveu: ${line.original.text}` : '';
    return [play, fixed].filter(Boolean).join('\n') || null;
  }

  protected openEditor(index: number): void {
    const d = this.data();
    const line = d?.lines[index];
    if (!d || !line || this.saving()) return;
    const open = this.editing();
    const focus = () => requestAnimationFrame(() => this.lineInput()?.nativeElement.focus());
    // O lápis da fala já aberta não joga fora o que se digitou nela.
    if (open?.index === index) return void focus();
    const show = () => {
      this.dropDraft();
      this.offered.set(null);
      this.editing.set({ index, text: line.text, speaker: line.speaker, draft: crypto.randomUUID() });
      focus();
    };
    if (!this.lineChanged()) return show();
    void this.askDiscard().then((yes) => {
      if (!yes) focus();
      // Enquanto a pergunta estava aberta, a edição ou a reunião podem ter mudado.
      else if (this.data() === d && this.editing() === open && !this.saving()) show();
    });
  }

  protected editLine(change: { text?: string; speaker?: TranscriptSpeaker }): void {
    if (this.saving()) return;
    this.editing.update((e) => e && { ...e, ...change });
    this.keepDraft();
  }

  protected cancelEditor(): void {
    // Desistir no meio do salvamento desiste também da saída que esperava por ele: a tela não muda sozinha depois.
    if (this.saving()) click();
    this.dropDraft();
    this.closeEditor();
  }

  /** Fecha e devolve o foco à fala, para quem usa o teclado não voltar ao começo. */
  protected closeEditor(): void {
    const index = this.editing()?.index;
    this.editing.set(null);
    requestAnimationFrame(() =>
      this.falas()
        .find((f) => f.nativeElement.dataset['index'] === String(index))
        ?.nativeElement.focus({ preventScroll: true }),
    );
  }

  protected openReplace({ term, replacement, skip }: ReplaceStart): void {
    const d = this.data();
    if (!d || this.saving() || this.unsaved()) return;
    this.offered.set(null);
    this.replaceError.set(null);
    this.replaceTyped.set(false);
    this.replacing.set({ key: d.key, term, replacement, skip });
  }

  protected closeReplace(): void {
    // Fechar no meio do salvamento não o desfaz: só desiste da saída que esperava por ele.
    if (this.saving()) {
      click();
      // Quem abriu a caixa está desabilitado até o fim, e o foco não pode sair do painel.
      requestAnimationFrame(() => this.host.nativeElement.querySelector<HTMLElement>('[data-testid="transcript-back"]')?.focus());
    }
    this.replacing.set(null);
  }

  protected replaceEverywhere(change: Replacement): void {
    const reading = this.nav.reading();
    const d = this.data();
    if (!reading || !d || this.saving()) return;
    const { projectId, meetingId } = reading;
    this.saving.set(true);
    this.replaceError.set(null);
    // Confirmada, a troca é por salvar mesmo sem nada digitado: se falhar, sair pergunta.
    this.replaceTyped.set(true);
    this.writing = this.api.meetings
      .correctEverywhere({ projectId, meetingId, ...change })
      .then((transcript) => {
        // A pessoa pode ter aberto outra reunião enquanto gravava.
        if (this.data()?.key === d.key) {
          this.loaded.set({ ...d, ...transcript });
          this.replacing.set(null);
        }
        void this.ws.refresh(projectId);
      })
      // Com a caixa aberta, o erro aparece dentro dela, porque o aviso do app ficaria atrás; fechada, só o aviso sobra.
      .catch((error: unknown) => (this.replacing() ? this.replaceError : this.ws.error).set(errorMessage(error)))
      .finally(() => this.saving.set(false));
  }

  protected saveLine(offer = true): void {
    const reading = this.nav.reading();
    const d = this.data();
    const e = this.editing();
    if (!reading || !d || !e || this.saving() || !e.text.trim()) return;
    const { projectId, meetingId } = reading;
    this.saving.set(true);
    this.writing = this.ws
      .run(async () => {
        const transcript = await this.api.meetings.correctLine({
          projectId,
          meetingId,
          line: e.index,
          current: d.lines[e.index]!.text,
          text: e.text,
          speaker: e.speaker,
        });
        this.dropDraft(e.draft);
        // A pessoa pode ter aberto outra reunião enquanto gravava.
        if (this.data()?.key === d.key) {
          this.loaded.set({ ...d, ...transcript });
          this.closeEditor();
          const change = offer ? changedTerm(d.lines[e.index]!.text, e.text) : null;
          this.offered.set(change && { ...change, key: d.key, skip: e.index });
        }
        // As etapas aprovadas a partir desta reunião ficaram desatualizadas.
        void this.ws.refresh(projectId);
      })
      .finally(() => this.saving.set(false));
  }

  protected isCurrentTurn(item: Item): boolean {
    const current = this.current();
    return item.kind === 'turno' && item.falas.some((f) => f.index === current);
  }

  protected toggle(): void {
    const audio = this.audio;
    if (!audio) return;
    if (audio.paused) this.start();
    else audio.pause();
  }

  protected playFrom(line: TranscriptLine): void {
    this.playAt(line.start);
  }

  protected playAt(seconds: number): void {
    if (!this.audio) return;
    this.seek(seconds);
    this.start();
  }

  protected nextRate(): void {
    const next = RATES[(RATES.indexOf(this.rate()) + 1) % RATES.length] ?? 1;
    this.rate.set(next);
    if (this.audio) this.audio.playbackRate = next;
  }

  protected grab(event: PointerEvent): void {
    if (event.button !== 0 || !this.audio) return;
    try {
      (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    } catch {
      // Um ponteiro sintético não tem captura; o clique ainda pula.
    }
    this.dragging = true;
    this.resume = !this.audio.paused;
    this.audio.pause();
    this.seekTo(event);
  }

  protected drag(event: PointerEvent): void {
    if (this.dragging) this.seekTo(event);
  }

  protected release(event: PointerEvent): void {
    if (!this.dragging) return;
    this.dragging = false;
    if (event.type === 'pointerup') this.seekTo(event);
    if (this.resume) this.start();
  }

  protected key(event: KeyboardEvent): void {
    const audio = this.audio;
    if (!audio) return;
    const moves: Record<string, number> = {
      ArrowLeft: audio.currentTime - SKIP_SEC,
      ArrowRight: audio.currentTime + SKIP_SEC,
      Home: 0,
      End: this.duration(),
    };
    const to = moves[event.key];
    if (to !== undefined) this.seek(to);
    else if (event.key === ' ' || event.key === 'Enter') this.toggle();
    else return;
    event.preventDefault();
  }

  private seekTo(event: PointerEvent): void {
    const box = (event.currentTarget as HTMLElement).getBoundingClientRect();
    if (!box.width) return;
    this.seek(((event.clientX - box.left) / box.width) * this.duration());
  }

  private seek(seconds: number): void {
    if (!this.audio) return;
    const t = Math.max(0, Math.min(seconds, this.duration() || seconds));
    this.audio.currentTime = t;
    this.time.set(t);
  }

  /** `cited` é o pedido do trecho: só conta como tocado quando o áudio começa mesmo. */
  private start(cited?: number): void {
    // Fora da vista não toca: a leitura que termina depois de fechar o painel chega até aqui.
    if (!this.active()) return;
    const audio = this.audio;
    if (!audio) return;
    // Depois de um erro, o elemento recusa todo `play`.
    if (audio.error) {
      this.reload(audio);
      this.clearFailure();
    }
    void audio.play().then(() => {
      if (cited) this.nav.played = cited;
    }).catch((error: unknown) => {
      // Pausar logo depois de pedir o play (trocar de aba) rejeita a promessa sem nada ter falhado.
      // A falha do próprio áudio já foi avisada pelo evento `error`.
      if ((error as Error).name !== 'AbortError' && !audio.error) this.ws.error.set(errorMessage(error));
    });
  }

  private reload(audio: HTMLAudioElement): void {
    audio.src = freshUrl(audio.src);
    // Trocar o endereço recarrega o elemento, que volta ao começo e a 1×.
    audio.currentTime = this.time();
    audio.playbackRate = this.rate();
  }

  /** Só o aviso do áudio: um erro de outra origem continua na tela. */
  private clearFailure(): void {
    if (this.ws.error() === AUDIO_FAILED) this.ws.error.set(null);
  }

  private wait(): void {
    this.ready = false;
    this.loading.set(true);
  }

  /** O som saiu quando o tempo anda: abrir a saída de áudio ainda leva até ~1 s depois do `playing`. */
  private follow(audio: HTMLAudioElement): void {
    // 1 ms: o Chromium arredonda a posição pedida no pulo, e isso não é andar.
    if (this.ready && this.loading() && audio.currentTime - this.time() > 0.001) {
      this.loading.set(false);
    }
    this.time.set(audio.currentTime);
  }

  /** O `timeupdate` vem a cada ~250 ms; a cada quadro, a cabeça e as palavras andam lisas. */
  private startTicking(): void {
    this.playing.set(true);
    this.broken.set(false);
    this.wait();
    cancelAnimationFrame(this.frame);
    const tick = (): void => {
      if (!this.audio) return;
      this.follow(this.audio);
      this.frame = requestAnimationFrame(tick);
    };
    this.frame = requestAnimationFrame(tick);
  }

  private stopTicking(): void {
    this.playing.set(false);
    cancelAnimationFrame(this.frame);
    if (this.audio) this.time.set(this.audio.currentTime);
  }
}

let audioRequests = 0;

/**
 * O Chromium lembra a falha pela URL, até com o elemento desmontado: a mesma URL falha sem pedir o arquivo.
 * Com outra busca ele pede; o protocolo só lê o caminho.
 */
function freshUrl(url: string): string {
  return `${url.split('?')[0]}?${++audioRequests}`;
}

/** A fala do rascunho: a única com o mesmo tempo, texto e falante de quando o editor abriu. Na dúvida, nenhuma. */
function placeOf(lines: TranscriptLine[], { from, speaker }: LineDraft): number | null {
  const same = lines.flatMap((l, i) => (l.start === from.start && l.end === from.end && l.text === from.text && l.speaker === from.speaker ? [i] : []));
  const index = same.length === 1 ? same[0]! : null;
  if (index === null) return null;
  // Salvar com um falante que saiu da reunião falharia, e a lista mostraria outro no lugar dele.
  return lines.some((l) => l.speaker === speaker) || lines[index]!.original?.speaker === speaker ? index : null;
}

function alreadySaved(lines: TranscriptLine[], { from, text, speaker }: LineDraft): boolean {
  return lines.some((l) => l.start === from.start && l.end === from.end && l.text === tidyLine(text) && l.speaker === speaker);
}

function keyOf(projectId: string, meetingId: string): string {
  return `${projectId}\n${meetingId}`;
}

/** Falas em ordem de tempo, juntas em turnos por falante, com as notas cortando no tempo delas. */
function itemsOf(lines: readonly TranscriptLine[], notes: readonly MeetingNote[]): Item[] {
  const order = lines.map((line, index) => ({ line, index })).sort((a, b) => a.line.start - b.line.start);
  const pending = [...notes].sort((a, b) => a.at - b.at);
  const items: Item[] = [];
  let turn = null as Extract<Item, { kind: 'turno' }> | null;
  for (const fala of order) {
    while (pending.length && pending[0]!.at < fala.line.start) {
      items.push({ kind: 'nota', note: pending.shift()! });
      turn = null;
    }
    if (turn?.speaker !== fala.line.speaker) {
      turn = { kind: 'turno', speaker: fala.line.speaker, start: fala.line.start, falas: [] };
      items.push(turn);
    }
    turn.falas.push(fala);
  }
  for (const note of pending) items.push({ kind: 'nota', note });
  return items;
}

/** Junta as barras em `count` grupos, cada um com o pico do grupo: um estalo curto não some ao encolher. */
function fitBars(bars: readonly number[], count: number): number[] {
  if (count <= 0) return [];
  if (bars.length <= count) return [...bars];
  return Array.from({ length: count }, (_, i) =>
    Math.max(...bars.slice(Math.floor((i * bars.length) / count), Math.floor(((i + 1) * bars.length) / count))),
  );
}
