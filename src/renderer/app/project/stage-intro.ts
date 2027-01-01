import { Component, computed, input, output } from '@angular/core';
import type { StageId, StageStatus, StageSummary } from '../../../shared/contracts';
import { icons } from '../core/icons';
import { STAGE_NAMES } from './stage-bar';

interface Intro {
  title: string;
  lead: string;
  /** O que a etapa lê e o que ela entrega. */
  takes: string;
  gives: string;
}

const INTRO: Record<StageId, Intro> = {
  reunioes: {
    title: 'Grave a primeira reunião',
    lead: 'O áudio fica neste computador e vira transcrição, com quem falou e quando.',
    takes: 'Uma conversa gravada aqui, ou um áudio, vídeo ou transcrição que você já tem.',
    gives: 'O texto de cada fala, de onde saem a ata e os requisitos.',
  },
  ata: {
    title: 'O que ficou combinado',
    lead: 'A ata resume a reunião: as decisões, as pendências e quem disse o quê.',
    takes: 'A transcrição da reunião e as suas notas.',
    gives: 'Uma ata em que cada ponto leva ao momento do áudio.',
  },
  requisitos: {
    title: 'O que o sistema precisa fazer',
    lead: 'Cada pedido da reunião vira um item que dá para testar e que o cliente reconhece.',
    takes: 'A ata aprovada e as falas da transcrição.',
    gives: 'Requisitos e regras de negócio, com critério de aceite e a fala de origem.',
  },
  arquitetura: {
    title: 'Como o sistema vai ser montado',
    lead: 'As peças do sistema, como elas conversam e por que foram escolhidas.',
    takes: 'Os requisitos aprovados.',
    gives: 'Um diagrama e as decisões, cada uma ligada aos requisitos que atende.',
  },
  roadmap: {
    title: 'Em que ordem construir',
    lead: 'O projeto dividido em fases que um desenvolvedor, ou um agente, consegue executar.',
    takes: 'A arquitetura aprovada e os requisitos.',
    gives: 'Fases com tarefas e critérios de pronto, mais o registro das decisões técnicas.',
  },
};

/** O que falta fazer na etapa anterior, pela situação dela. */
const MISSING: Partial<Record<StageStatus, string>> = { 'nao-iniciada': 'gerar e aprovar', desatualizada: 'atualizar e aprovar' };

/** A etapa anterior que falta aprovar para esta começar. A Reunião não tem aprovação. */
export function blockedBy(stages: readonly StageSummary[], stage: StageId): StageSummary | null {
  const before = stages[stages.findIndex((s) => s.id === stage) - 1];
  return before && before.id !== 'reunioes' && before.status !== 'aprovada' ? before : null;
}

/** A abertura de uma etapa ainda vazia: o que ela é, o botão que a começa, o que entra e o que sai. */
@Component({
  selector: 'app-stage-intro',
  template: `
    <p class="caption">Etapa {{ order() }} de {{ stages().length }}</p>
    <h2 class="titulo-vazio">{{ intro().title }}</h2>
    <p class="sobre">{{ intro().lead }}</p>
    <div class="acoes"><ng-content /></div>
    @if (blocked(); as before) {
      <p class="antes" data-testid="stage-blocked">
        <svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="icons.alert" /></svg>
        <span>Falta {{ missing[before.status] ?? 'aprovar' }} {{ names[before.id] }}.</span>
        <button class="btn btn-ghost" data-testid="stage-before" (click)="openStage.emit(before.id)">Abrir {{ before.label }}</button>
      </p>
    }
    <ng-content select="[extra]" />
    <dl>
      <div><dt>Entra</dt><dd>{{ intro().takes }}</dd></div>
      <div><dt>Sai</dt><dd>{{ intro().gives }}</dd></div>
    </dl>
  `,
  styles: `
    :host {
      display: block;
      width: 100%;
      padding-top: clamp(24px, 10vh, 112px);
    }
    .caption {
      margin: 0 0 var(--space-2);
      color: var(--text-muted);
    }
    .sobre {
      max-width: 46ch;
      margin: var(--space-2) 0 0;
      color: var(--text-muted);
      text-wrap: pretty;
    }
    .acoes {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--space-2);
      margin-top: 20px;
    }
    .antes {
      display: flex;
      align-items: center;
      gap: var(--space-2);
      margin: var(--space-4) 0 0;
      font: var(--font-ui);
    }
    .antes span {
      min-width: 0;
    }
    .antes .icon {
      color: var(--warning);
    }
    .antes .btn {
      flex: none;
      color: var(--accent-ink);
    }
    dl {
      margin: 40px 0 0;
      border-top: 1px solid var(--hair);
      font: var(--font-ui);
    }
    dl div {
      display: grid;
      grid-template-columns: 72px 1fr;
      padding: var(--space-3) 0;
      border-bottom: 1px solid var(--hair);
    }
    dt {
      font-weight: 600;
    }
    dd {
      margin: 0;
      color: var(--text-muted);
      text-wrap: pretty;
    }
  `,
})
export class StageIntro {
  readonly stages = input.required<readonly StageSummary[]>();
  readonly stage = input.required<StageId>();
  /** A etapa anterior, quando é ela que falta (`blockedBy`). */
  readonly blocked = input<StageSummary | null>(null);
  readonly openStage = output<StageId>();

  protected readonly icons = icons;
  protected readonly names = STAGE_NAMES;
  protected readonly missing = MISSING;
  protected readonly intro = computed(() => INTRO[this.stage()]);
  protected readonly order = computed(() => this.stages().findIndex((s) => s.id === this.stage()) + 1);
}
