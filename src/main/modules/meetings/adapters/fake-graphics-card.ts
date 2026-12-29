import type { CardInfo } from '../domain/graphics-card';
import type { GraphicsCard } from '../ports';

/** Uma placa de mentira, para os testes e o smoke não dependerem da máquina. Sem argumento, não há placa. */
export class FakeGraphicsCard implements GraphicsCard {
  approved: Promise<CardInfo | null> | null = null;
  broken: string | null = null;
  tests = 0;
  private on = false;

  constructor(
    private readonly cards: readonly CardInfo[] = [],
    /** Quanto o teste leva, ou o erro dele. */
    private readonly result: number | Error = 46,
  ) {}

  enabled(): boolean {
    return this.on;
  }
  enable(): void {
    this.on = true;
    this.broken = null;
  }
  failure(): string | null {
    return this.broken;
  }
  async missingBytes(): Promise<number> {
    return 1_257_617_607;
  }
  async list(): Promise<CardInfo[]> {
    return [...this.cards];
  }
  async test(): Promise<number> {
    this.tests++;
    if (this.result instanceof Error) throw this.result;
    return this.result;
  }
}
