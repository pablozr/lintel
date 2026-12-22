import type { Diagram } from '../diagram';
import type { StageId } from './projects.contract';

export const artifactsChannels = {
  exportPdf: 'artifacts:export-pdf',
  architecture: 'artifacts:architecture',
  saveConstitution: 'artifacts:save-constitution',
  exportDiagram: 'artifacts:export-diagram',
} as const;

/** Uma regra da constituição: vale para todas as decisões do arquiteto (fase 5). */
export interface ConstitutionRule {
  /** `C-01`. Vazio numa regra nova: o app dá o número ao gravar. */
  id: string;
  text: string;
  /** Tecnologias que nenhuma decisão pode usar por causa desta regra. */
  forbids: string[];
}

export interface ArchitectureDecision {
  /** `D-01`. */
  id: string;
  title: string;
  decision: string;
  reason: string;
  /** Os IDs de requisito que ela atende (ADR-0016). */
  requirements: string[];
  /** Os nós do diagrama em que ela aparece. */
  nodes: string[];
  alternatives: { option: string; rejected: string }[];
  tradeoffs: string[];
  sources: { title: string; url: string }[];
}

export interface Architecture {
  decisions: ArchitectureDecision[];
  /** O papel de cada nó e os requisitos que ele cobre. */
  components: { node: string; role: string; requirements: string[] }[];
  chokepoints: { node: string; risk: string; mitigation: string; decisions: string[] }[];
  /** Como a arquitetura respeita cada regra da constituição. */
  compliance: { rule: string; how: string }[];
  /** Restrições ditas nas reuniões que o arquiteto propõe virar regra. */
  suggestions: { text: string; forbids: string[]; origin: string }[];
}

/** O que a etapa de arquitetura mostra. */
export interface ArchitectureView {
  /** Null enquanto não há diagrama; com erro de sintaxe, vem o que deu para ler. */
  diagram: Diagram | null;
  architecture: Architecture | null;
  constitution: ConstitutionRule[];
  /** Sugestões que ainda não estão na constituição. */
  suggestions: Architecture['suggestions'];
  problems: string[];
  /** O texto de cada requisito, para mostrar ao lado do ID. */
  requirements: { id: string; text: string }[];
}

export type DiagramFormat = 'svg' | 'png' | 'pdf';

export interface ArtifactsApi {
  /**
   * Exporta um documento da etapa (caminho relativo à pasta dela) como PDF formal, no arquivo que
   * o usuário escolher. Devolve onde gravou, ou null se ele cancelou.
   */
  exportPdf(projectId: string, stage: StageId, path: string): Promise<string | null>;
  /** O diagrama, as decisões, a constituição e o que a checagem acha deles. */
  architecture(projectId: string): Promise<ArchitectureView>;
  /** Grava `projeto/constituicao.md`, com um commit, e devolve as regras numeradas. */
  saveConstitution(projectId: string, rules: ConstitutionRule[]): Promise<ConstitutionRule[]>;
  /**
   * Grava o diagrama que a tela desenhou (ADR-0012) no arquivo que o usuário escolher: o texto do
   * SVG, para `svg` e `pdf`, ou os bytes da imagem, para `png`. Null se ele cancelou.
   */
  exportDiagram(projectId: string, format: DiagramFormat, data: string | Uint8Array): Promise<string | null>;
}
