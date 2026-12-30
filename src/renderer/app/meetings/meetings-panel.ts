import { Component, computed, DestroyRef, effect, inject, input, output, signal, untracked } from '@angular/core';
import {
  type AudioRetention,
  type ChosenTranscript,
  type ImportedTranscript,
  type MeetingMode,
  type MeetingSummary,
  type TranscriptState,
} from '../../../shared/contracts';
import { LINTEL_API } from '../core/api';
import { Confirm } from '../core/confirm';
import { errorMessage, meetingName } from '../core/format';
import { icons } from '../core/icons';
import { AudioRetentionDialog } from './audio-retention-dialog';
import { ImportMenu, type ImportKind } from './import-menu';
import { ImportTranscriptDialog } from './import-transcript-dialog';
import { clock, meter, Recorder } from './recorder';
import { MeetingNav } from './meeting-nav';

const MODES: { id: MeetingMode; label: string; hint: string }[] = [
  { id: 'online', label: 'Online', hint: 'Você no microfone, os outros pelo som do computador' },
  { id: 'presencial', label: 'Presencial', hint: 'Todos na mesma sala, só o microfone' },
  { id: 'hibrida', label: 'Híbrida', hint: 'Gente na sala e gente na chamada' },
];

/** Estados que ainda precisam de atualização de progresso. */
const BUSY: (TranscriptState | undefined)[] = ['na-fila', 'baixando', 'removendo-eco', 'medindo', 'transcrevendo', 'separando-falantes'];
const POLL_MS = 2_000;

/** Etapa Reuniões, no painel do artefato: preparar e gravar uma reunião, anotar durante e listar as gravadas. */
@Component({
  selector: 'app-meetings-panel',
  imports: [AudioRetentionDialog, ImportMenu, ImportTranscriptDialog],
  template: `
    <section class="painel">
      @if (state() === 'fechado' && meetings().length) {
        <div class="topo">
          <h2>Reuniões <span>{{ meetings().length }}</span></h2>
          <button class="btn btn-ghost icone" data-testid="open-retention" title="Prazo do áudio" aria-label="Prazo do áudio" (click)="retentionOpen.set(true)">
            <svg viewBox="0 0 24 24"><path [attr.d]="icons.timer" /></svg>
          </button>
          <app-import-menu (chosen)="choose($event)" />
          <button class="btn" data-testid="new-recording" (click)="prepare()">
            <svg class="rec" viewBox="0 0 24 24"><path [attr.d]="icons.mic" /></svg>
            Nova gravação
          </button>
        </div>
        @if (retention().expired.length; as n) {
          <div class="vencido" data-testid="retention-notice">
            <span>{{ n === 1 ? '1 áudio passou' : n + ' áudios passaram' }} do prazo de {{ retention().days }} {{ retention().days === 1 ? 'dia' : 'dias' }}.</span>
            <button class="btn btn-ghost" data-testid="review-expired" (click)="retentionOpen.set(true)">Rever</button>
          </div>
        }
      }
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

      @if (state() === 'preparando' || state() === 'pronto') {
        <div class="cartao" data-testid="rec-setup">
          <h2>Nova gravação</h2>
          <div class="seg" role="radiogroup" aria-label="Modo">
            @for (m of modes; track m.id) {
              <button
                role="radio"
                [attr.aria-checked]="mode() === m.id"
                [attr.data-testid]="'rec-mode-' + m.id"
                (click)="setMode(m.id)"
              >
                {{ m.label }}
              </button>
            }
          </div>
          <p class="caption dica">{{ modeHint() }}</p>

          <label class="campo">
            <span class="caption">Microfone</span>
            <select class="input" data-testid="rec-mic" [value]="micId() ?? ''" (change)="setMic($any($event.target).value)">
              <option value="">Padrão do Windows</option>
              @for (mic of mics(); track mic.deviceId) {
                @if (mic.deviceId !== 'default') {
                  <option [value]="mic.deviceId">{{ mic.label || 'Microfone' }}</option>
                }
              }
            </select>
          </label>

          @if (mode() !== 'presencial') {
            <label class="marcar">
              <input
                type="checkbox"
                data-testid="rec-headphones"
                [checked]="headphones()"
                (change)="headphones.set($any($event.target).checked)"
              />
              Estou de fone
            </label>
          }

          <div class="medidores">
            <div class="medidor">
              <span class="caption">Microfone</span>
              <span class="barra"><span [style.width.%]="micLevel()"></span></span>
            </div>
            @if (mode() !== 'presencial') {
              <div class="medidor">
                <span class="caption">Sistema</span>
                <span class="barra"><span [style.width.%]="sysLevel()"></span></span>
              </div>
            }
          </div>

          <div class="acoes">
            <button class="btn btn-ghost" (click)="cancel()">Cancelar</button>
            <button class="btn gravar" data-testid="rec-start" [disabled]="state() !== 'pronto'" (click)="start()">
              <span class="ponto-rec"></span>
              Gravar
            </button>
          </div>
        </div>
      }

      @if ((state() === 'gravando' || state() === 'parando') && rec.projectId() !== projectId()) {
        <p class="caption">Há uma gravação em curso em outro projeto. Pare aquela antes de gravar aqui.</p>
      } @else if (state() === 'gravando' || state() === 'parando') {
        <div class="cartao" data-testid="rec-live">
          <div class="palco">
            <span class="timer" data-testid="rec-timer">{{ clock(rec.elapsed()) }}</span>
            <span class="onda" aria-hidden="true">
              @for (bar of rec.wave(); track $index) {
                <i [style.height.%]="8 + bar * 0.92"></i>
              }
            </span>
            <button class="btn btn-ghost" data-testid="rec-mini" title="Acompanhar e anotar numa janela pequena, sempre visível" (click)="openMini()">
              Mini janela
            </button>
            <button class="btn" data-testid="rec-stop" [disabled]="state() === 'parando'" (click)="stop()">
              <svg viewBox="0 0 24 24"><path [attr.d]="icons.stop" /></svg>
              {{ state() === 'parando' ? 'Parando…' : 'Parar' }}
            </button>
          </div>
          <div class="medidores">
            <div class="medidor">
              <span class="caption">Microfone</span>
              <span class="barra"><span [style.width.%]="micLevel()"></span></span>
            </div>
            @if (mode() !== 'presencial') {
              <div class="medidor">
                <span class="caption">Sistema</span>
                <span class="barra"><span [style.width.%]="sysLevel()"></span></span>
              </div>
            }
          </div>
          <input
            class="input"
            data-testid="rec-note"
            placeholder="Anotar (Enter marca o tempo)"
            [disabled]="state() === 'parando'"
            (keydown.enter)="addNote($any($event.target))"
          />
          @if (rec.leak()) {
            <p class="caption vazamento" data-testid="rec-leak">
              O microfone está captando o som da chamada, mesmo de fone. O eco sai na transcrição.
            </p>
          }
          @for (note of rec.notes(); track $index) {
            <p class="nota"><span class="mono tempo">{{ clock(note.at) }}</span><span>{{ note.text }}</span></p>
          }
          @if (draft().length) {
            <div class="rascunho" data-testid="rec-draft">
              <span class="caption">Rascunho ao vivo: a transcrição final sai ao parar</span>
              @for (line of draft(); track line.at + (line.track ?? '')) {
                <p class="fala">
                  <span class="mono tempo">{{ clock(line.at) }}</span>
                  <span>
                    @if (line.track) {
                      <span class="falante">{{ line.track === 'mic' ? 'Você' : 'Outros' }}</span>
                    }
                    {{ line.text }}
                  </span>
                </p>
              }
            </div>
          }
        </div>
      }

      @if (rec.error() ?? error(); as message) {
        <p class="erro" data-testid="rec-error">{{ message }}</p>
      }

      @for (m of meetings(); track m.id) {
        <div class="item" data-testid="meeting-item">
          <div class="linha">
            <span class="nome" [title]="m.id">{{ name(m) }}</span>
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
            <span class="espaco"></span>
            @if (m.transcript?.state === 'pronta') {
              <button class="btn btn-ghost" data-testid="open-transcript" (click)="nav.open(projectId(), m.id)">Ver transcrição</button>
            }
            @if (m.audio.length && (!m.transcript || m.transcript.state === 'falhou')) {
              <button class="btn btn-ghost" data-testid="transcribe" (click)="transcribe(m)">
                {{ m.transcript ? 'Tentar de novo' : 'Transcrever' }}
              </button>
            }
            @if (m.audio.length) {
              <button class="btn btn-ghost" data-testid="delete-audio" title="Apagar áudio" aria-label="Apagar áudio" (click)="deleteAudio(m)">
                <svg viewBox="0 0 24 24"><path [attr.d]="icons.trash" /></svg>
              </button>
            }
          </div>
          <span class="caption">
            <span class="tempo">{{ clock(m.durationSec) }}</span> · {{ modeLabel(m.mode) }}
            @if (m.transcript; as t) {
              ·
              <span
                class="transcricao"
                [class.aviso]="t.state === 'falhou'"
                [attr.title]="t.error"
                [attr.data-state]="t.state"
                data-testid="meeting-transcript"
                >{{ transcriptLabel(t.state, t.progress) }}</span
              >
            }
          </span>
        </div>
      } @empty {
        @if (state() === 'fechado') {
          <div class="convite">
            <h2 class="titulo-vazio">Grave a primeira reunião</h2>
            <p>O áudio fica neste computador e vira transcrição, com quem falou e quando.</p>
            <button class="btn btn-primary" data-testid="new-recording" (click)="prepare()">
              <svg viewBox="0 0 24 24"><path [attr.d]="icons.mic" /></svg>
              Nova gravação
            </button>
            <app-import-menu (chosen)="choose($event)" />
            <div class="modos">
              @for (m of modes; track m.id) {
                <button (click)="prepare(m.id)"><b>{{ m.label }}</b><span>{{ m.hint }}</span></button>
              }
            </div>
          </div>
        }
      }
    </section>
  `,
  styles: `
    .painel {
      display: flex;
      flex-direction: column;
      gap: var(--space-3);
    }
    .topo {
      display: flex;
      align-items: center;
      gap: var(--space-3);
    }
    h2:not(.titulo-vazio) {
      flex: 1;
      margin: 0;
      font: 600 15px/22px var(--font-sans);
      letter-spacing: -0.01em;
    }
    .topo h2 span {
      margin-left: 2px;
      font-weight: 400;
      color: var(--text-subtle);
    }
    .vencido {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-3);
      color: var(--text-muted);
    }
    .vencido .btn {
      margin-right: -10px;
    }
    .convite {
      padding-top: 12vh;
    }
    .convite > p {
      max-width: 400px;
      margin: var(--space-2) 0 20px;
      color: var(--text-muted);
      text-wrap: pretty;
    }
    .modos {
      margin-top: 40px;
    }
    .modos button {
      display: grid;
      grid-template-columns: 96px 1fr;
      width: calc(100% + 24px);
      margin: 0 -12px;
      padding: 11px 12px;
      border: 0;
      border-top: 1px solid var(--hair);
      background: transparent;
      color: var(--text-muted);
      font: var(--font-ui);
      text-align: left;
      cursor: pointer;
    }
    .modos button:hover {
      background: var(--hover);
    }
    .modos b {
      color: var(--text);
    }
    .cartao {
      display: flex;
      flex-direction: column;
      gap: var(--space-3);
      padding: 20px;
      border: 1px solid var(--border);
      border-radius: var(--radius-xl);
      background: var(--raised);
      box-shadow: var(--shadow-low);
    }
    .dica {
      margin: 0;
    }
    .palco {
      display: flex;
      align-items: center;
      gap: 20px;
    }
    .timer {
      font: 500 36px/40px var(--font-mono);
      letter-spacing: -0.04em;
      font-variant-numeric: tabular-nums;
    }
    .onda {
      flex: 1;
      display: flex;
      align-items: center;
      gap: 3px;
      height: 40px;
      min-width: 0;
      overflow: hidden;
    }
    .onda i {
      flex: 1;
      max-width: 4px;
      min-height: 3px;
      border-radius: 2px;
      background: var(--danger);
      transition: height var(--motion-fast) linear;
    }
    .campo {
      display: flex;
      flex-direction: column;
      gap: var(--space-1);
    }
    .marcar {
      display: flex;
      align-items: center;
      gap: var(--space-2);
      font: var(--font-ui);
    }
    .medidores {
      display: flex;
      flex-direction: column;
      gap: var(--space-2);
    }
    .medidor {
      display: grid;
      grid-template-columns: 72px 1fr;
      align-items: center;
      gap: var(--space-2);
    }
    .barra {
      display: block;
      height: 4px;
      border-radius: var(--radius-sm);
      background: var(--selected);
      overflow: hidden;
    }
    .barra span {
      display: block;
      height: 100%;
      background: var(--text-muted);
      transition: width var(--motion-fast) linear;
    }
    .acoes {
      display: flex;
      justify-content: flex-end;
      gap: var(--space-2);
    }
    .ponto-rec {
      width: 8px;
      height: 8px;
      flex: none;
      border-radius: 50%;
      background: var(--danger);
    }
    .btn .rec {
      color: var(--danger);
    }
    .nota,
    .fala {
      display: grid;
      grid-template-columns: 52px 1fr;
      margin: 0;
      font: var(--font-body);
    }
    .vazamento {
      margin: 0;
      color: var(--warning);
    }
    .rascunho {
      display: flex;
      flex-direction: column;
      gap: var(--space-1);
    }
    .fala {
      color: var(--text-muted);
    }
    .falante {
      font-weight: 600;
    }
    .tempo {
      color: var(--text-subtle);
      font-variant-numeric: tabular-nums;
    }
    .item {
      display: flex;
      flex-direction: column;
      gap: 2px;
      padding: 10px 0;
      border-top: 1px solid var(--hair);
    }
    .item .btn {
      margin-right: -10px;
    }
    .item .btn + .btn {
      margin-left: var(--space-1);
    }
    .linha {
      display: flex;
      align-items: center;
      gap: var(--space-2);
      min-height: 28px;
    }
    .nome {
      font: 500 14px/21px var(--font-sans);
      white-space: nowrap;
    }
    .transcricao {
      font-variant-numeric: tabular-nums;
    }
    .transcricao.aviso {
      color: var(--warning);
    }
    .convite app-import-menu {
      align-self: center;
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
  protected readonly icons = icons;
  protected readonly modes = MODES;
  protected readonly clock = clock;

  readonly projectId = input.required<string>();
  /** Uma gravação ou uma transcrição terminou: a pasta da etapa ganhou arquivos. */
  readonly stopped = output();

  protected readonly meetings = signal<MeetingSummary[]>([]);
  protected readonly retention = signal<AudioRetention>({ days: null, expired: [] });
  protected readonly retentionOpen = signal(false);
  protected readonly mics = signal<MediaDeviceInfo[]>([]);
  protected readonly mode = signal<MeetingMode>('online');
  protected readonly modeHint = computed(() => MODES.find((m) => m.id === this.mode())?.hint ?? '');
  protected readonly micId = signal<string | null>(null);
  protected readonly headphones = signal(false);
  protected readonly error = signal<string | null>(null);
  /** O arquivo escolhido (VTT ou gravação), enquanto a pessoa confirma a data e a importação anda. */
  protected readonly importing = signal<{ kind: ImportKind; chosen: ChosenTranscript } | null>(null);

  protected readonly state = this.rec.state;
  protected readonly micLevel = computed(() => meter(this.rec.levels().mic));
  /** As últimas falas do rascunho: o cartão não cresce sem fim numa reunião longa. */
  protected readonly draft = computed(() => this.rec.draft().slice(-8));
  protected readonly sysLevel = computed(() => meter(this.rec.levels().sistema));

  private poll: ReturnType<typeof setTimeout> | undefined;
  private visit = { pending: Promise.resolve(), nextFull: 0 };
  private destroyed = false;
  /** A releitura mais nova que segura um aviso: só ela pode dá-lo por visto. */
  private keeping: object | null = null;

  constructor() {
    inject(DestroyRef).onDestroy(this.rec.onStopped((id) => void this.afterStop(id)));
    inject(DestroyRef).onDestroy(() => (this.destroyed = true));
    effect((cleanup) => {
      const projectId = this.projectId();
      untracked(() => void this.openProject(projectId));
      cleanup(() => {
        clearTimeout(this.poll);
        // Uma resposta antiga não pertence nem a uma nova visita ao mesmo projeto.
        this.visit = { pending: Promise.resolve(), nextFull: 0 };
      });
    });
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
      const retention = await this.api.meetings.expiredAudio(projectId);
      if (!current()) return;
      this.retention.set(retention);
      // Uma transcrição que acabou de ficar pronta pôs arquivos na pasta da etapa.
      const wasBusy = new Map<string, boolean>();
      for (const { id, transcript } of before) {
        if (!wasBusy.has(id)) wasBusy.set(id, BUSY.includes(transcript?.state));
      }
      const finished = meetings.some((m) => m.transcript?.state === 'pronta' && wasBusy.get(m.id));
      if (finished) this.stopped.emit();
    } catch (error) {
      if (current()) this.error.set(errorMessage(error));
    }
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
    const prefs = await this.api.meetings.prefs();
    const mode = chosen ?? prefs.mode;
    this.mode.set(mode);
    this.micId.set(prefs.micId);
    this.headphones.set(prefs.headphones);
    await this.rec.open(prefs.micId, mode);
    // Os nomes dos microfones só vêm depois da permissão.
    this.mics.set(await this.rec.microphones());
  }

  protected async setMode(mode: MeetingMode): Promise<void> {
    const before = this.mode();
    this.mode.set(mode);
    // O loopback só abre se o modo pede e não estava aberto; o contrário só desliga a trilha.
    if ((before === 'presencial') !== (mode === 'presencial')) await this.rec.open(this.micId(), mode);
  }

  protected async setMic(id: string): Promise<void> {
    this.micId.set(id || null);
    await this.rec.open(this.micId(), this.mode());
  }

  protected async cancel(): Promise<void> {
    await this.rec.close();
  }

  protected async start(): Promise<void> {
    const mode = this.mode();
    const headphones = mode !== 'presencial' && this.headphones();
    const micLabel = this.mics().find((m) => m.deviceId === this.micId())?.label ?? 'Padrão do Windows';
    await this.api.meetings.prefs({ mode, micId: this.micId(), headphones: this.headphones() });
    await this.rec.start(this.projectId(), mode, headphones, micLabel);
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
      if (visit === this.visit) await this.refresh(this.projectId());
    } catch (error) {
      if (visit === this.visit) this.error.set(errorMessage(error));
    }
  }
}
