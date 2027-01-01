import { settingsChannels, type AgentAccessView, type Appearance, type Settings, type ThemeChoice } from '../../shared/contracts';
import { expectString, type IpcRegistry } from '../platform/ipc';
import { readAppearance, type SettingsFile } from '../platform/settings';

export interface SettingsIpcDeps {
  settings: SettingsFile;
  /** Troca o tema da janela na hora. */
  applyTheme(theme: ThemeChoice): void;
  /** Liga ou desliga o aviso de chamada na hora. */
  detectCalls(on: boolean): void;
  /** Ligaram o palpite privado: os projetos silenciados voltam a perguntar. */
  unmuteHunches(): void;
  chooseFolder(): Promise<string | null>;
  /** Os projetos que podem ser liberados a outros agentes, com o estado da ocultação de cada um. */
  projects(): Promise<Omit<AgentAccessView['projects'][number], 'shared'>[]>;
  agentCommand(): string;
}

export function registerSettingsIpc(ipc: IpcRegistry, deps: SettingsIpcDeps): void {
  const view = (): Settings => {
    const { defaultRoot, appearance, denoise, detectCalls, hunches } = deps.settings.get();
    return { defaultRoot, appearance, denoise, detectCalls, hunches };
  };
  const agentAccess = async (): Promise<AgentAccessView> => {
    const projects = await deps.projects();
    const { agentAccess: access } = deps.settings.get();
    return {
      noticeAccepted: access.acceptedAt !== null,
      command: deps.agentCommand(),
      projects: projects.map((project) => ({ ...project, shared: access.projects.includes(project.id) })),
    };
  };
  ipc.handle(settingsChannels.get, view);
  ipc.handle(settingsChannels.agentAccess, agentAccess);
  ipc.handle(settingsChannels.acceptAgentNotice, () => {
    const access = deps.settings.get().agentAccess;
    if (!access.acceptedAt) deps.settings.update({ agentAccess: { ...access, acceptedAt: new Date().toISOString() } });
    return agentAccess();
  });
  ipc.handle(settingsChannels.setAgentAccess, async (_e, id, shared) => {
    const projectId = expectString(id, 'projeto');
    if (typeof shared !== 'boolean') throw new TypeError('Liberação inválida.');
    if (shared && !(await deps.projects()).some((project) => project.id === projectId)) throw new TypeError('Projeto não encontrado.');
    const access = deps.settings.get().agentAccess;
    if (shared && !access.acceptedAt) throw new TypeError('Aceite o aviso antes de liberar um projeto.');
    const others = access.projects.filter((other) => other !== projectId);
    deps.settings.update({ agentAccess: { ...access, projects: shared ? [...others, projectId] : others } });
    return agentAccess();
  });
  ipc.handle(settingsChannels.setDefaultRoot, (_e, path) => {
    const root = expectString(path, 'pasta').trim();
    if (!root) throw new TypeError('Escolha uma pasta.');
    deps.settings.update({ defaultRoot: root });
    return view();
  });
  ipc.handle(settingsChannels.chooseFolder, () => deps.chooseFolder());
  ipc.handle(settingsChannels.setAppearance, (_e, value) => {
    const { appearance } = readAppearance(value);
    if (!appearance) throw new TypeError('Aparência inválida.');
    deps.settings.update({ appearance: appearance satisfies Appearance });
    deps.applyTheme(appearance.theme);
    return view();
  });
  ipc.handle(settingsChannels.setDenoise, (_e, on) => {
    if (typeof on !== 'boolean') throw new TypeError('Redução de ruído inválida.');
    deps.settings.update({ denoise: on });
    return view();
  });
  ipc.handle(settingsChannels.setDetectCalls, (_e, on) => {
    if (typeof on !== 'boolean') throw new TypeError('Aviso de chamada inválido.');
    deps.settings.update({ detectCalls: on });
    deps.detectCalls(on);
    return view();
  });
  ipc.handle(settingsChannels.setHunches, (_e, on) => {
    if (typeof on !== 'boolean') throw new TypeError('Palpite inválido.');
    deps.settings.update({ hunches: on });
    if (on) deps.unmuteHunches();
    return view();
  });
}
