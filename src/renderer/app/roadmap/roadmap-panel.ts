import { Component, computed, effect, inject, input, output, signal, untracked, viewChild } from '@angular/core';
import type { AdrState, RoadmapMode, RoadmapPhase, RoadmapView } from '../../../shared/contracts';
import type { Diagram } from '../../../shared/diagram';
import { parseMarkdown } from '../../../shared/markdown';
import { linkedDocument } from '../../../shared/stage-paths';
import { noPositions, type DiagramPositions } from '../../../shared/diagram-positions';
import { LINTEL_API } from '../core/api';
import { clockSeconds, meetingName } from '../core/format';
import { icons } from '../core/icons';
import { Workspace } from '../core/workspace';
import { exportData } from '../diagram/diagram-export';
import { DiagramView } from '../diagram/diagram-view';
import { MarkdownView, type TimeRef } from '../project/markdown-view';
import { IssuesPanel } from './issues-panel';
import { PhaseMap, phaseList, taskCount } from './phase-map';

const MODES: { id: RoadmapMode; label: string; text: string }[] = [
  { id: 'rapido', label: 'Rápido', text: 'Uma fase só e poucas ADRs, para projeto pequeno.' },
  { id: 'completo', label: 'Completo', text: 'Uma ADR por decisão e quantas fases o projeto pedir.' },
];

const STATE_LABEL: Record<AdrState, string> = { proposta: 'Proposta', aceita: 'Aceita', substituida: 'Substituída' };

/** As fases em linha do tempo e, ao lado, as ADRs com a fala que originou cada uma; antes delas, a escolha do modo. */
@Component({
  selector: 'app-roadmap-panel',
  imports: [DiagramView, IssuesPanel, MarkdownView, PhaseMap],
  template: `
    @if (view(); as v) {
      @if (shown()) {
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
              <!-- O primário da tela é "Gerar roadmap", na abertura da etapa. -->
              <button class="btn" data-testid="roadmap-ask" [disabled]="!canAsk()" (click)="start()">Escrever ADRs e roadmap</button>
            </section>
          } @else {
            <p class="fraco" data-testid="roadmap-blocked">As decisões da arquitetura viram ADRs, e os requisitos viram as fases.</p>
          }
        }

        @if (v.summary) {
          <p class="resumo">{{ v.summary }}</p>
        }
        @if (v.phases.length) {
          <app-issues-panel [projectId]="projectId()" [revision]="revision()" [asked]="issuesAsked()" />
        }
        <div class="colunas">
          @if (v.phases.length) {
            <section #fases aria-label="Fases">
              <!-- Com duas fases, as duas já cabem na tela: o mapa só repetiria a lista. -->
              @if (v.phases.length > 2) {
                <app-phase-map data-testid="phase-map" [phases]="v.phases" (go)="goTo(fases, $event)" />
              }
              <ol class="trilha">
                @for (p of v.phases; track p.number) {
                  <li class="fase" data-testid="phase" [class.proxima]="!p.dependsOn.length">
                    <span class="no" aria-hidden="true">{{ p.number }}</span>
                    <h3 tabindex="-1" [attr.data-phase]="p.number"><span class="leitor">Fase {{ p.number }}: </span>{{ p.name }}</h3>
                    <span class="caption" data-testid="phase-meta">{{ about(p, v.phases) }}</span>
                    <app-markdown-view class="objetivo" [blocks]="goals()[$index]!" [times]="true" [resolve]="resolve" (document)="file.emit($event)" (time)="time.emit($event)" />
                    @for (wave of p.waves; track $index) {
                      <div class="onda">
                        <h4 [title]="$first ? 'Pode começar já' : 'Depende das anteriores'">
                          {{ $first ? 'Primeiro' : 'Depois' }}
                          @if (wave.length > 1) {
                            <small>em paralelo</small>
                          }
                        </h4>
                        <ul class="tarefas" data-testid="wave">
                          @for (t of wave; track $index) {
                            <li>
                              <span class="mono codigo">{{ t.id }}</span>
                              <span>{{ t.task }}@if (t.dependsOn.length) {<span class="fraco"> Depois de {{ after(t.dependsOn) }}.</span>}</span>
                            </li>
                          }
                        </ul>
                      </div>
                    }
                    <div class="pe">
                      <details class="mais">
                        <summary>
                          Pronto quando e o que fica fora
                          <svg class="icon seta" viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="icons.chevronDown" /></svg>
                        </summary>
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
                      </details>
                      <button class="btn btn-ghost" data-testid="open-phase" [attr.aria-label]="'Abrir a fase ' + p.number" (click)="file.emit(p.path)">Abrir a fase</button>
                    </div>
                  </li>
                }
              </ol>
            </section>
          } @else if (v.adrs.length) {
            <section>
              <h3 class="titulo">Fases</h3>
              <p class="fraco">As ADRs estão escritas, mas ainda não há fases.</p>
              <button class="btn" data-testid="phases-ask" [disabled]="!canAsk()" (click)="ask.emit('/roadmap Monte as fases a partir das ADRs que já existem.')">Montar as fases</button>
            </section>
          }
          @if (v.adrs.length) {
            <section class="decisoes" aria-label="Decisões técnicas">
              <h3 class="titulo">Decisões técnicas</h3>
              @for (a of v.adrs; track a.number) {
                <details class="item" data-testid="adr" [attr.data-adr]="a.number">
                  <summary>
                    <span class="nome" [class.velha]="a.state === 'substituida'">{{ a.title }}</span>
                    <svg class="icon seta" viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="icons.chevronDown" /></svg>
                    <span class="meta">
                      <span class="mono codigo">{{ a.number }}</span>
                      <span class="estado" [class]="a.state">{{ state[a.state] }}{{ a.replacedBy ? ' pela ' + a.replacedBy : '' }}</span>
                      @if (a.rules.length && a.state !== 'substituida') {
                        <span>{{ a.rules.length === 1 ? '1 regra na CI' : a.rules.length + ' regras na CI' }}</span>
                      }
                    </span>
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
        </div>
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
      overflow-wrap: anywhere;
      container-type: inline-size;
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
    }
    .modo strong {
      display: block;
      font-weight: 500;
      color: var(--text);
    }
    .resumo {
      max-width: 60ch;
      font-size: 17px;
      line-height: 27px;
      color: var(--text-muted);
    }
    .colunas {
      display: grid;
      grid-template-columns: minmax(0, 1fr) 272px;
      align-items: start;
      gap: 72px;
      margin-top: var(--space-4);
    }
    @media (max-width: 1240px) {
      .colunas {
        grid-template-columns: minmax(0, 1fr);
        gap: var(--space-6);
      }
    }
    /* Com o painel do lado aberto, a janela é larga e a coluna do documento não. */
    @container (max-width: 760px) {
      .colunas {
        grid-template-columns: minmax(0, 1fr);
        gap: var(--space-6);
      }
    }
    .trilha {
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .fase {
      position: relative;
      padding: 0 0 40px 44px;
    }
    .fase:last-child {
      padding-bottom: 0;
    }
    .fase:not(:last-child)::before {
      content: '';
      position: absolute;
      top: 32px;
      bottom: 4px;
      left: 13px;
      width: 1px;
      background: var(--border);
    }
    .no {
      position: absolute;
      top: 0;
      left: 0;
      display: grid;
      place-items: center;
      width: 28px;
      height: 28px;
      border-radius: 50%;
      background: var(--selected);
      font: 600 12.5px var(--font-sans);
    }
    .proxima > .no {
      background: var(--accent-subtle);
      color: var(--accent-ink);
    }
    .fase > h3 {
      display: inline;
      margin-right: var(--space-2);
      font: 600 18px/28px var(--font-sans);
      letter-spacing: -0.015em;
      scroll-margin-top: var(--space-6);
      border-radius: var(--radius-sm);
    }
    .objetivo {
      --md-font: 400 15px/23px var(--font-sans);
      margin: var(--space-1) 0 var(--space-4);
      color: var(--text-muted);
    }
    .onda {
      display: grid;
      grid-template-columns: 76px minmax(0, 1fr);
      border-top: 1px solid var(--hair);
    }
    .onda > h4 {
      margin: 0;
      padding-top: 12px;
      line-height: 20px;
    }
    .onda small {
      display: block;
      font: inherit;
    }
    .item {
      border-top: 1px solid var(--hair);
    }
    .decisoes > .titulo {
      margin-bottom: var(--space-2);
    }
    summary {
      display: flex;
      align-items: center;
      list-style: none;
      cursor: pointer;
    }
    .item summary {
      flex-wrap: wrap;
      gap: 2px var(--space-2);
      padding: 14px 0;
      font: 500 14px/20px var(--font-sans);
    }
    .meta {
      display: flex;
      flex-wrap: wrap;
      flex-basis: 100%;
      gap: var(--space-2);
      font: var(--font-caption);
      color: var(--text-muted);
    }
    .estado.aceita {
      color: var(--success);
    }
    .estado.proposta {
      color: var(--warning);
    }
    .codigo {
      flex: none;
      color: var(--text-muted);
    }
    .nome {
      flex: 1;
      min-width: 0;
    }
    .nome.velha {
      color: var(--text-muted);
      text-decoration: line-through;
    }
    .seta {
      flex: none;
      color: var(--text-subtle);
      transition: transform var(--motion-fast) var(--motion-easing);
    }
    [open] > summary .seta {
      transform: rotate(180deg);
    }
    .corpo {
      padding-bottom: var(--space-4);
    }
    .pe {
      display: flex;
      flex-wrap: wrap;
      align-items: baseline;
      gap: var(--space-2);
      padding-top: var(--space-1);
      border-top: 1px solid var(--hair);
    }
    .pe > .btn {
      margin-right: -10px;
    }
    .mais {
      flex: 1 1 260px;
      min-width: 0;
    }
    .mais > summary {
      width: fit-content;
      gap: var(--space-2);
      min-height: 32px;
      border-radius: var(--radius-sm);
      font: var(--font-ui);
      color: var(--text-muted);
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
      gap: 14px;
      padding: var(--space-3) 0;
      font: 400 14.5px/20px var(--font-sans);
    }
    .tarefas li + li {
      border-top: 1px solid var(--hair);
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
      flex-direction: column;
      align-items: flex-start;
      gap: var(--space-1);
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
  /** Falso com um documento aberto: o painel fica montado para o menu "Entregar" continuar valendo. */
  readonly shown = input(true);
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
  /** O objetivo é texto livre do YAML: aqui ele se lê como na página da fase. */
  protected readonly goals = computed(() => (this.view()?.phases ?? []).map((p) => parseMarkdown(p.goal)));
  /** Os links do objetivo são relativos à pasta do roadmap, como no arquivo da fase. */
  protected readonly resolve = (href: string): string | null => {
    const view = this.view();
    return view && linkedDocument('roadmap', 'README.md', href, new Map([...view.phases, ...view.adrs].map(({ path }) => [path, path])));
  };
  protected readonly picked = signal<RoadmapMode | null>(null);
  readonly busy = signal(false);
  /** Onde o último pacote foi salvo. */
  readonly saved = signal('');
  readonly hasPhases = computed(() => !!this.view()?.phases.length);
  /** Quantas vezes pediram as issues pelo menu; cada pedido abre o painel delas e leva o foco. */
  protected readonly issuesAsked = signal(0);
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
        this.issuesAsked.set(0);
      });
    });
    effect(() => {
      if (!this.shown()) untracked(() => this.issuesAsked.set(0));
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

  /** O tamanho da fase, o que ela espera e o que só anda depois dela. */
  protected about(phase: RoadmapPhase, phases: readonly RoadmapPhase[]): string {
    const next = phases.filter((p) => p.dependsOn.includes(phase.number)).map((p) => p.number);
    return [taskCount(phase), phase.dependsOn.length ? `depois ${phaseList(phase.dependsOn, 'da')}` : 'pode começar já', next.length && `libera ${phaseList(next, 'a')}`].filter(Boolean).join(' · ');
  }

  /** O YAML pode repetir uma tarefa em `depende_de`; a frase não. */
  protected after(tasks: readonly string[]): string {
    return [...new Set(tasks)].join(', ');
  }

  /** Leva à fase e põe o foco no título dela, para o teclado e o leitor de tela continuarem dali. */
  protected goTo(phases: HTMLElement, number: number): void {
    const title = phases.querySelector<HTMLElement>(`[data-phase="${number}"]`);
    title?.focus({ preventScroll: true });
    title?.scrollIntoView({ block: 'start' });
  }

  protected adrTitle(number: string): string {
    return this.view()?.adrs.find((a) => a.number === number)?.title ?? 'ADR não encontrada';
  }

  protected openAdr(number: string): void {
    const path = this.view()?.adrs.find((a) => a.number === number)?.path;
    if (path) this.file.emit(path);
  }

  showIssues(): void {
    this.issuesAsked.update((n) => n + 1);
  }

  /** O pacote leva o diagrama em PNG, que só a tela sabe desenhar: `drawn` continua daqui. */
  async pack(): Promise<void> {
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
