/** As pastas-raiz onde há projetos. Guardadas nas configurações, fora do SQLite. */
export interface ProjectRoots {
  defaultRoot(): string;
  known(): string[];
  remember(root: string): void;
}
