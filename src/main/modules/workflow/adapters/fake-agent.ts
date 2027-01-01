import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type { ModelOption, ProviderId } from '../../../../shared/contracts';
import { CLI_DEFAULT_MODEL } from '../domain/providers';
import type { AgentAskInput, AgentEvent, AgentPort, AgentRunInput, LoginCheck } from '../ports';

/** Um passo do roteiro do falso: emitir um evento, escrever um arquivo ou esperar o cancelamento. */
export type FakeStep = AgentEvent | { type: 'escrever'; path: string; content: string } | { type: 'esperar-cancelar' };

/**
 * Provedor de mentira para os testes: segue um roteiro e escreve de verdade na pasta.
 * Não aplica escopo, como o Codex: quem barra é a conferência do diff.
 */
export class FakeAgent implements AgentPort {
  readonly runs: AgentRunInput[] = [];
  readonly asks: AgentAskInput[] = [];
  /** O que o falso responde a uma pergunta. */
  answer: (input: AgentAskInput) => FakeStep[] = () => [{ type: 'fim' }];
  private sessions = 0;

  constructor(
    readonly provider: ProviderId,
    private readonly script: (input: AgentRunInput) => FakeStep[],
    private readonly login: LoginCheck = { installed: true, loggedIn: true, mode: 'assinatura', detail: 'falso' },
  ) {}

  async *run(input: AgentRunInput): AsyncIterable<AgentEvent> {
    if (input.signal.aborted) return;
    this.runs.push(input);
    yield { type: 'sessao', session: input.resume ?? `${this.provider}-${++this.sessions}` };
    yield* this.play(this.script(input), input);
  }

  async *ask(input: AgentAskInput): AsyncIterable<AgentEvent> {
    if (input.signal.aborted) return;
    this.asks.push(input);
    yield* this.play(this.answer(input), input);
  }

  private async *play(steps: FakeStep[], input: { cwd: string; signal: AbortSignal }): AsyncIterable<AgentEvent> {
    for (const step of steps) {
      if (input.signal.aborted) return;
      if (step.type === 'escrever') {
        const file = join(input.cwd, step.path);
        mkdirSync(dirname(file), { recursive: true });
        writeFileSync(file, step.content);
        yield { type: 'arquivo-alterado', path: step.path };
      } else if (step.type === 'esperar-cancelar') {
        await new Promise<void>((resolve) => {
          if (input.signal.aborted) resolve();
          else input.signal.addEventListener('abort', () => resolve(), { once: true });
        });
        return;
      } else yield step;
    }
  }

  async checkLogin(): Promise<LoginCheck> {
    return this.login;
  }

  async listModels(): Promise<ModelOption[]> {
    return [CLI_DEFAULT_MODEL, { id: `${this.provider}-falso`, label: 'Falso', description: 'Para os testes', efforts: ['low', 'high'] }];
  }
}
