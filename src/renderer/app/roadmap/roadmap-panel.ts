import { Component, effect, inject, input, output, signal, untracked, viewChild } from '@angular/core';
import type { AdrState, RoadmapMode, RoadmapView } from '../../../shared/contracts';
import type { Diagram } from '../../../shared/diagram';
import { noPositions, type DiagramPositions } from '../../../shared/diagram-positions';
import { LINTEL_API } from '../core/api';
import { clockSeconds, meetingName } from '../core/format';
import { icons } from '../core/icons';
import { Workspace } from '../core/workspace';
import { exportData } from '../diagram/diagram-export';
import { DiagramView } from '../diagram/diagram-view';
import type { TimeRef } from '../project/markdown-view';
import { IssuesPanel } from './issues-panel';

const MODES: { id: RoadmapMode; label: string; text: string }[] = [
  { id: 'rapido', label: 'Rápido', text: 'Uma fase só e poucas ADRs, para projeto pequeno.' },
  { id: 'completo', label: 'Completo', text: 'Uma ADR por decisão e quantas fases o projeto pedir.' },
];

const STATE_LABEL: Record<AdrState, string> = { proposta: 'proposta', aceita: 'aceita', substituida: 'substituída' };

/** As fases em ondas e as ADRs com a fala que originou cada uma; antes delas, a escolha do modo. */
@Component({
  selector: 'app-roadmap-panel',
  imports: [DiagramView, IssuesPanel],
  template: `
    @if (view(); as v) {
      @if (v.problems.length) {
        <details class="problemas" data-testid="roadmap-problems">
          <summary>
            <svg class="icon" viewBox="0 0 24 24"><path [attr.d]="icons.alert" /></svg>
            {{ v.problems.length === 1 ? '1 ponto a corrigir' : v.problems.length + ' pontos a corrigir' }} no roadmap
          </summary>
          <ul>
            @for (problem of v.problems; track $index) {
              <li>{{ problem }}</li>
            }
          </ul>
        </details>
      }
      @if (v.warnings.length) {
        <details class="problemas avisos" data-testid="roadmap-warnings">
          <summary>{{ v.warnings.length === 1 ? '1 aviso' : v.warnings.length + ' avisos' }}</summary>
          <ul>
            @for (warning of v.warnings; track $index) {
              <li>{{ warning }}</li>
            }
          </ul>
        </details>
      }

      @if (!v.mode && !v.problems.length) {
        @if (v.suggestion; as s) {
          <section data-testid="roadmap-start">
            <h3 class="titulo">Tamanho do roadmap</h3>
            <p class="fraco">
              Com {{ s.requirements }} {{ s.requirements === 1 ? 'requisito' : 'requisitos' }} e {{ s.decisions }} {{ s.decisions === 1 ? 'decisão' : 'decisões' }}, a sugestão é o modo {{ s.mode === 'rapido' ? 'rápido' : 'completo' }}.
            </p>
            <div class="modos" role="radiogroup" aria-label="Tamanho do roadmap">
              @for (m of modes; track m.id) {
                <label class="modo" [class.escolhido]="m.id === chosen()">
                  <input type="radio" name="modo" [attr.data-testid]="'mode-' + m.id" [checked]="m.id === chosen()" (change)="picked.set(m.id)" />
                  <span><strong>{{ m.label }}</strong>{{ m.text }}</span>
                </label>
              }
            </div>
            <button class="btn btn-primary" data-testid="roadmap-ask" [disabled]="!canAsk()" (click)="start()">Escrever ADRs e roadmap</button>
          </section>
        } @else {
          <p class="fraco" data-testid="roadmap-blocked">As ADRs saem das decisões da arquitetura, e as fases, dos requisitos. Gere as duas etapas antes.</p>
        }
      }

      @if (v.summary) {
        <p>{{ v.summary }}</p>
      }
      @if (v.phases.length) {
        <section>
          <header>
            <h3 class="titulo">Fases</h3>
            @if (saved(); as file) {
              <span class="caption" data-testid="package-saved" [title]="file">Pacote salvo</span>
            }
            <button class="btn btn-ghost" data-testid="export-package" title="Requisitos, diagrama, fases, ADRs e AGENTS.md num zip, para a raiz do repositório" [disabled]="busy()" (click)="pack()">
              {{ busy() ? 'Montando…' : 'Baixar pacote para os devs' }}
            </button>
          </header>
          @for (p of v.phases; track p.number) {
            <details class="item" data-testid="phase" [open]="v.phases.length === 1">
              <summary>
                <span class="mono codigo">{{ p.number }}</span>
                <span class="nome">{{ p.name }}</span>
                @if (p.dependsOn.length) {
                  <span class="caption">depois da {{ p.dependsOn.join(' e da ') }}</span>
                }
                <svg class="icon seta" viewBox="0 0 24 24"><path [attr.d]="icons.chevronDown" /></svg>
              </summary>
              <div class="corpo">
                <p>{{ p.goal }}</p>
                @for (wave of p.waves; track $index) {
                  <h4>Onda {{ $index + 1 }}{{ wave.length > 1 ? ', em paralelo' : '' }}</h4>
                  <ul class="tarefas" data-testid="wave">
                    @for (t of wave; track $index) {
                      <li>
                        <span class="mono codigo">{{ t.id }}</span>
                        <span>{{ t.task }}@if (t.dependsOn.length) {<span class="fraco"> Depois de {{ t.dependsOn.join(', ') }}.</span>}</span>
                      </li>
                    }
                  </ul>
                }
                <h4>Fica fora</h4>
                <ul>
                  @for (o of p.outside; track $index) {
                    <li>{{ o }}</li>
                  }
                </ul>
                <h4>Pronto quando</h4>
                <ul>
                  @for (d of p.done; track $index) {
                    <li>{{ d.criterion }}<span class="fraco verificar">{{ d.check }}</span></li>
                  }
                </ul>
                <p class="ids">
                  @for (n of p.adrs; track n) {
                    <button class="id" [title]="adrTitle(n)" (click)="openAdr(n)">ADR {{ n }}</button>
                  }
                  @for (id of p.requirements; track id) {
                    <button class="id" title="Ver o requisito" (click)="requirement.emit(id)">{{ id }}</button>
                  }
                </p>
                <button class="btn btn-ghost abrir" data-testid="open-phase" (click)="file.emit(p.path)">Abrir a fase inteira</button>
              </div>
            </details>
          }
          <app-issues-panel [projectId]="projectId()" [revision]="revision()" />
        </section>
      } @else if (v.adrs.length) {
        <section>
          <h3 class="titulo">Fases</h3>
          <p class="fraco">As ADRs estão escritas, mas ainda não há fases.</p>
          <button class="btn" data-testid="phases-ask" [disabled]="!canAsk()" (click)="ask.emit('/roadmap Monte as fases a partir das ADRs que já existem.')">Montar as fases</button>
        </section>
      }
      @if (v.adrs.length) {
        <section>
          <h3 class="titulo">Decisões (ADRs)</h3>
          @for (a of v.adrs; track a.number) {
            <details class="item" data-testid="adr" [attr.data-adr]="a.number">
              <summary>
                <span class="mono codigo">{{ a.number }}</span>
                <span class="nome" [class.velha]="a.state === 'substituida'">{{ a.title }}</span>
                @if (a.rules.length && a.state !== 'substituida') {
                  <span class="caption">{{ a.rules.length === 1 ? '1 regra na CI' : a.rules.length + ' regras na CI' }}</span>
                }
                @if (a.state !== 'aceita') {
                  <span class="caption">{{ state[a.state] }}{{ a.replacedBy ? ' pela ' + a.replacedBy : '' }}</span>
                }
                <svg class="icon seta" viewBox="0 0 24 24"><path [attr.d]="icons.chevronDown" /></svg>
              </summary>
              <div class="corpo">
                <p>{{ a.decision }}</p>
                @if (a.rules.length) {
                  <h4>Regras de dependência</h4>
                  <p class="fraco">
                    @switch (a.state) {
                      @case ('aceita') { O pacote dos devs confere na CI (só JavaScript e TypeScript): }
                      @case ('proposta') { Só será cobrada na CI quando a ADR for aceita (só JavaScript e TypeScript): }
                      @default { Esta ADR foi substituída: a regra não é mais cobrada. }
                    }
                  </p>
                  <ul data-testid="adr-rules">
                    @for (r of a.rules; track $index) {
                      <li>Arquivos em <code>{{ r.from }}</code> não podem importar {{ r.forbidden.endsWith('/') ? 'a pasta' : 'o pacote' }} <code>{{ r.forbidden }}</code>. {{ r.reason }}</li>
                    }
                  </ul>
                }
                <h4>De onde veio</h4>
                @for (o of a.origins; track o.requirement) {
                  <div class="origem" data-testid="adr-origin">
                    <button class="id" [title]="o.text" (click)="requirement.emit(o.requirement)">{{ o.requirement }}</button>
                    @if (o.speech; as s) {
                      <p>
                        “{{ s.quote }}”
                        <span class="fraco quem">
                          {{ s.speaker }}, {{ meetingName(s.meeting) }}
                          <button class="id tempo" data-testid="adr-time" [title]="'Ouvir a reunião de ' + s.time" (click)="time.emit({ seconds: seconds(s.time), meeting: s.meeting })">
                            <svg viewBox="0 0 24 24"><path [attr.d]="icons.play" /></svg>{{ s.time }}
                          </button>
                        </span>
                      </p>
                    } @else {
                      <p class="fraco">Inferido: nenhuma fala o sustenta.</p>
                    }
                  </div>
                } @empty {
                  <p class="fraco">Nenhum requisito ligado a esta decisão.</p>
                }
                <button class="btn btn-ghost abrir" data-testid="open-adr" (click)="file.emit(a.path)">Abrir a ADR inteira</button>
              </div>
            </details>
          }
        </section>
      }
    }
    @if (packing(); as diagram) {
      <div class="oculto" inert aria-hidden="true"><app-diagram-view [diagram]="diagram" [positions]="packPositions()" [whole]="true" (drawn)="drawn($event)" /></div>
    }
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      gap: var(--space-6);
    }
    header {
      display: flex;
      align-items: center;
      gap: var(--space-2);
    }
    header .titulo {
      flex: 1;
    }
    header .btn {
      margin-right: -10px;
    }
    .titulo {
      margin: 0;
      font: 600 15px/28px var(--font-sans);
    }
    p,
    ul {
      margin: 0;
      font: var(--font-body);
    }
    .fraco {
      color: var(--text-muted);
    }
    section > .btn {
      margin-top: var(--space-3);
    }
    .modos {
      margin-top: var(--space-3);
      border-bottom: 1px solid var(--hair);
    }
    .modo {
      display: flex;
      gap: var(--space-3);
      padding: 10px 0;
      border-top: 1px solid var(--hair);
      font: var(--font-body);
      color: var(--text-muted);
      cursor: pointer;
    }
    .modo input {
      margin: 4px 0 0;
      accent-color: var(--accent);
    }
    .modo strong {
      display: block;
      font-weight: 500;
      color: var(--text);
    }
    .item {
      border-top: 1px solid var(--hair);
    }
    summary {
      display: flex;
      align-items: center;
      gap: var(--space-3);
      list-style: none;
      cursor: pointer;
    }
    .item summary {
      min-height: 40px;
      font: 500 14px/20px var(--font-sans);
    }
    summary .caption {
      flex: none;
      font-weight: 400;
    }
    .codigo {
      flex: none;
      color: var(--text-subtle);
    }
    .nome {
      flex: 1;
      padding: var(--space-2) 0;
    }
    .nome.velha {
      color: var(--text-subtle);
      text-decoration: line-through;
    }
    .seta {
      color: var(--text-subtle);
      transition: transform var(--motion-fast) var(--motion-easing);
    }
    [open] > summary .seta {
      transform: rotate(180deg);
    }
    .corpo {
      padding: 0 28px var(--space-4) 0;
    }
    h4 {
      margin: var(--space-3) 0 2px;
      font: var(--font-caption);
      color: var(--text-subtle);
    }
    ul {
      padding-left: 18px;
    }
    code {
      font: 400 12px var(--font-mono);
    }
    .tarefas {
      padding: 0;
      list-style: none;
    }
    .tarefas li {
      display: flex;
      gap: var(--space-3);
      padding: 2px 0;
    }
    .verificar {
      display: block;
      margin-bottom: var(--space-1);
    }
    .ids {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-1);
      margin: var(--space-3) 0 0;
    }
    .id {
      flex: none;
      padding: 1px 6px;
      border: 0;
      border-radius: var(--radius-sm);
      background: var(--hover);
      color: var(--text-muted);
      font: 400 12px/18px var(--font-mono);
      cursor: pointer;
    }
    .id:hover {
      background: var(--selected);
      color: var(--text);
    }
    .origem {
      display: flex;
      align-items: flex-start;
      gap: var(--space-3);
      padding: var(--space-1) 0;
    }
    .quem {
      display: block;
    }
    .tempo svg {
      width: 10px;
      height: 10px;
      margin-right: 3px;
      fill: currentColor;
    }
    .abrir {
      margin: var(--space-2) 0 0 -10px;
    }
    .problemas summary {
      gap: var(--space-2);
      color: var(--warning);
      font: var(--font-ui);
    }
    .problemas.avisos summary {
      color: var(--text-muted);
    }
    .problemas ul {
      margin-top: var(--space-2);
      color: var(--text-muted);
    }
    /* O diagrama do pacote é desenhado fora da vista. */
    .oculto {
      position: fixed;
      top: 0;
      left: -4000px;
      width: 1920px;
      visibility: hidden;
    }
  `,
})
export class RoadmapPanel {
  private readonly api = inject(LINTEL_API);
  private readonly ws = inject(Workspace);
  protected readonly icons = icons;
  protected readonly modes = MODES;
  protected readonly state = STATE_LABEL;
  protected readonly meetingName = meetingName;
  protected readonly seconds = clockSeconds;

  readonly projectId = input.required<string>();
  /** Muda quando os arquivos da etapa podem ter mudado. */
  readonly revision = input<unknown>(0);
  /** A conversa ao lado é a desta etapa. */
  readonly canAsk = input(false);
  /** Um pedido pronto para a conversa enviar. */
  readonly ask = output<string>();
  /** Pediram para ver um requisito. */
  readonly requirement = output<string>();
  /** Pediram um documento, pelo caminho a partir da raiz do projeto. */
  readonly file = output<string>();
  /** Pediram um trecho de reunião. */
  readonly time = output<TimeRef>();

  protected readonly view = signal<RoadmapView | null>(null);
  protected readonly picked = signal<RoadmapMode | null>(null);
  protected readonly busy = signal(false);
  protected readonly saved = signal('');
  /** O diagrama sendo desenhado para o pacote. */
  protected readonly packing = signal<Diagram | null>(null);
  protected readonly packPositions = signal<DiagramPositions>(noPositions());
  private readonly drawing = viewChild(DiagramView);

  constructor() {
    effect(() => {
      this.projectId();
      untracked(() => {
        this.view.set(null);
        this.picked.set(null);
        this.saved.set('');
        this.packing.set(null);
        this.busy.set(false);
      });
    });
    effect(() => {
      const id = this.projectId();
      this.revision();
      untracked(() => {
        void this.ws.run(async () => {
          const view = await this.api.artifacts.roadmap(id);
          if (id === this.projectId()) this.view.set(view);
        });
      });
    });
  }

  protected chosen(): RoadmapMode | null {
    return this.picked() ?? this.view()?.suggestion?.mode ?? null;
  }

  protected start(): void {
    const mode = this.chosen();
    if (mode) this.ask.emit(`/adr Escreva as ADRs e o roadmap no modo ${mode === 'rapido' ? 'rápido' : 'completo'}.`);
  }

  protected adrTitle(number: string): string {
    return this.view()?.adrs.find((a) => a.number === number)?.title ?? 'ADR não encontrada';
  }

  protected openAdr(number: string): void {
    const path = this.view()?.adrs.find((a) => a.number === number)?.path;
    if (path) this.file.emit(path);
  }

  /** O pacote leva o diagrama em PNG, que só a tela sabe desenhar: `drawn` continua daqui. */
  protected async pack(): Promise<void> {
    const id = this.projectId();
    this.busy.set(true);
    this.saved.set('');
    await this.ws.run(async () => {
      const { diagram, positions } = await this.api.artifacts.architecture(id);
      if (!diagram) throw new Error('O pacote leva o diagrama da arquitetura, e ele falta ou não pôde ser lido.');
      if (id !== this.projectId()) return;
      this.packPositions.set(positions);
      this.packing.set(diagram);
    });
    if (!this.packing()) this.busy.set(false);
  }

  protected async drawn(error: string): Promise<void> {
    const id = this.projectId();
    await this.ws.run(async () => {
      const svg = this.drawing()?.slide();
      if (error || !svg) throw new Error(`Não foi possível desenhar o diagrama do pacote. ${error}`.trim());
      const file = await this.api.artifacts.exportPackage(id, (await exportData(svg, 'png')) as Uint8Array);
      if (file && id === this.projectId()) this.saved.set(file);
    });
    if (id !== this.projectId()) return;
    this.packing.set(null);
    this.busy.set(false);
  }
}
