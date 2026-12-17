import { Component, inject, signal } from '@angular/core';
import { LINTEL_API } from './core/api';

@Component({
  selector: 'app-root',
  template: `
    <main class="welcome">
      <h1 class="wordmark">Lintel</h1>
      <p class="tagline">Da reunião ao roadmap, com você aprovando cada passo.</p>
      <p class="version">versão <span data-testid="app-version">{{ version() }}</span></p>
    </main>
  `,
  styles: `
    .welcome {
      min-height: 100vh;
      display: grid;
      place-content: center;
      justify-items: center;
      gap: var(--space-3);
      text-align: center;
    }
    .wordmark {
      margin: 0;
      font-size: 92px;
      line-height: 1;
      font-weight: 600;
      letter-spacing: -0.055em;
    }
    .tagline {
      margin: 0;
      color: var(--text-muted);
    }
    .version {
      margin: 0;
      font: var(--font-caption);
      color: var(--text-subtle);
    }
    .version span {
      font-family: var(--font-mono);
      color: var(--accent-ink);
    }
  `,
})
export class App {
  private readonly api = inject(LINTEL_API);
  protected readonly version = signal('');

  constructor() {
    void this.api.app.version().then((v) => this.version.set(v));
  }
}
