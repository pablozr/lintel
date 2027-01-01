import { contextBridge, ipcRenderer } from 'electron';
import {
  appChannels,
  artifactsChannels,
  jobsChannels,
  meetingsChannels,
  miniChannels, searchChannels,
  projectsChannels,
  settingsChannels,
  workflowChannels,
  codeChannels,
  type LintelApi,
  type RunEvent,
} from '../shared/contracts';

function on<T>(channel: string, listener: (payload: T) => void): () => void {
  const handler = (_event: unknown, payload: T) => listener(payload);
  ipcRenderer.on(channel, handler);
  return () => ipcRenderer.removeListener(channel, handler);
}

const api: LintelApi = {
  app: {
    version: () => ipcRenderer.invoke(appChannels.version),
    prerequisites: () => ipcRenderer.invoke(appChannels.prerequisites),
    setUnsaved: (on) => ipcRenderer.invoke(appChannels.setUnsaved, on),
  },
  projects: {
    list: () => ipcRenderer.invoke(projectsChannels.list),
    create: (input) => ipcRenderer.invoke(projectsChannels.create, input),
    open: (id) => ipcRenderer.invoke(projectsChannels.open, id),
    rename: (id, name) => ipcRenderer.invoke(projectsChannels.rename, id, name),
    archive: (id) => ipcRenderer.invoke(projectsChannels.archive, id),
    history: (id, stage) => ipcRenderer.invoke(projectsChannels.history, id, stage),
    hasDocument: (id, stage) => ipcRenderer.invoke(projectsChannels.hasDocument, id, stage),
    documents: (id, stage) => ipcRenderer.invoke(projectsChannels.documents, id, stage),
    restore: (id, stage, hash) => ipcRenderer.invoke(projectsChannels.restore, id, stage, hash),
    approve: (id, stage, by) => ipcRenderer.invoke(projectsChannels.approve, id, stage, by),
    diff: (id, stage, hash) => ipcRenderer.invoke(projectsChannels.diff, id, stage, hash),
    backUp: (id, dir) => ipcRenderer.invoke(projectsChannels.backUp, id, dir),
    restoreBackup: (dir) => ipcRenderer.invoke(projectsChannels.restoreBackup, dir),
    setAudioRetention: (id, days) => ipcRenderer.invoke(projectsChannels.setAudioRetention, id, days),
    redaction: (id) => ipcRenderer.invoke(projectsChannels.redaction, id),
    setRedaction: (id, names) => ipcRenderer.invoke(projectsChannels.setRedaction, id, names),
    vocabulary: (id) => ipcRenderer.invoke(projectsChannels.vocabulary, id),
    setVocabulary: (id, terms) => ipcRenderer.invoke(projectsChannels.setVocabulary, id, terms),
  },
  settings: {
    get: () => ipcRenderer.invoke(settingsChannels.get),
    setDefaultRoot: (path) => ipcRenderer.invoke(settingsChannels.setDefaultRoot, path),
    chooseFolder: () => ipcRenderer.invoke(settingsChannels.chooseFolder),
    setAppearance: (appearance) => ipcRenderer.invoke(settingsChannels.setAppearance, appearance),
    setDenoise: (on) => ipcRenderer.invoke(settingsChannels.setDenoise, on),
    setDetectCalls: (on) => ipcRenderer.invoke(settingsChannels.setDetectCalls, on),
    agentAccess: () => ipcRenderer.invoke(settingsChannels.agentAccess),
    acceptAgentNotice: () => ipcRenderer.invoke(settingsChannels.acceptAgentNotice),
    setAgentAccess: (projectId, shared) => ipcRenderer.invoke(settingsChannels.setAgentAccess, projectId, shared),
  },
  jobs: {
    list: () => ipcRenderer.invoke(jobsChannels.list),
    retry: (id) => ipcRenderer.invoke(jobsChannels.retry, id),
  },
  workflow: {
    thread: (projectId, stage) => ipcRenderer.invoke(workflowChannels.thread, projectId, stage),
    send: (input) => ipcRenderer.invoke(workflowChannels.send, input),
    cancel: (runId) => ipcRenderer.invoke(workflowChannels.cancel, runId),
    providers: () => ipcRenderer.invoke(workflowChannels.providers),
    acceptConsent: (provider) => ipcRenderer.invoke(workflowChannels.acceptConsent, provider),
    skills: () => ipcRenderer.invoke(workflowChannels.skills),
    getSettings: () => ipcRenderer.invoke(workflowChannels.getSettings),
    setSettings: (settings) => ipcRenderer.invoke(workflowChannels.setSettings, settings),
    models: (provider) => ipcRenderer.invoke(workflowChannels.models, provider),
    catchUp: (input) => ipcRenderer.invoke(workflowChannels.catchUp, input),
    cancelCatchUp: () => ipcRenderer.invoke(workflowChannels.cancelCatchUp),
    onEvent: (listener) => {
      // O evento do Electron não passa para a página: só o payload.
      const handler = (_event: unknown, payload: RunEvent) => listener(payload);
      ipcRenderer.on(workflowChannels.event, handler);
      return () => ipcRenderer.removeListener(workflowChannels.event, handler);
    },
  },
  code: {
    get: (projectId) => ipcRenderer.invoke(codeChannels.get, projectId),
    link: (projectId) => ipcRenderer.invoke(codeChannels.link, projectId),
    unlink: (projectId) => ipcRenderer.invoke(codeChannels.unlink, projectId),
    acceptConsent: (projectId, provider) => ipcRenderer.invoke(codeChannels.acceptConsent, projectId, provider),
    state: (projectId) => ipcRenderer.invoke(codeChannels.state, projectId),
    approve: (projectId, by) => ipcRenderer.invoke(codeChannels.approve, projectId, by),
  },
  search: {
    meetings: (input) => ipcRenderer.invoke(searchChannels.meetings, input),
  },
  meetings: {
    list: (projectId) => ipcRenderer.invoke(meetingsChannels.list, projectId),
    start: (input) => ipcRenderer.invoke(meetingsChannels.start, input),
    chunk: (chunk) => ipcRenderer.invoke(meetingsChannels.chunk, chunk),
    stop: (input) => ipcRenderer.invoke(meetingsChannels.stop, input),
    deleteAudio: (projectId, meetingId) => ipcRenderer.invoke(meetingsChannels.deleteAudio, projectId, meetingId),
    expiredAudio: (projectId) => ipcRenderer.invoke(meetingsChannels.expiredAudio, projectId),
    deleteExpiredAudio: (projectId, meetingIds) =>
      ipcRenderer.invoke(meetingsChannels.deleteExpiredAudio, projectId, meetingIds),
    prefs: (next) => ipcRenderer.invoke(meetingsChannels.prefs, next),
    transcribe: (projectId, meetingId) => ipcRenderer.invoke(meetingsChannels.transcribe, projectId, meetingId),
    summary: (projectId, meetingId) => ipcRenderer.invoke(meetingsChannels.summary, projectId, meetingId),
    transcript: (projectId, meetingId) => ipcRenderer.invoke(meetingsChannels.transcript, projectId, meetingId),
    waveform: (projectId, meetingId) => ipcRenderer.invoke(meetingsChannels.waveform, projectId, meetingId),
    nameSpeakers: (input) => ipcRenderer.invoke(meetingsChannels.nameSpeakers, input),
    correctLine: (input) => ipcRenderer.invoke(meetingsChannels.correctLine, input),
    correctEverywhere: (input) => ipcRenderer.invoke(meetingsChannels.correctEverywhere, input),
    voices: () => ipcRenderer.invoke(meetingsChannels.voices),
    deleteVoice: (voiceId) => ipcRenderer.invoke(meetingsChannels.deleteVoice, voiceId),
    backUpVoices: (password) => ipcRenderer.invoke(meetingsChannels.backUpVoices, password),
    restoreVoices: (password) => ipcRenderer.invoke(meetingsChannels.restoreVoices, password),
    models: () => ipcRenderer.invoke(meetingsChannels.models),
    downloadModels: () => ipcRenderer.invoke(meetingsChannels.downloadModels),
    addExample: (projectId) => ipcRenderer.invoke(meetingsChannels.addExample, projectId),
    chooseTranscript: (projectId) => ipcRenderer.invoke(meetingsChannels.chooseTranscript, projectId),
    importTranscript: (projectId, startedAt) => ipcRenderer.invoke(meetingsChannels.importTranscript, projectId, startedAt),
    chooseRecording: (projectId) => ipcRenderer.invoke(meetingsChannels.chooseRecording, projectId),
    importRecording: (projectId, startedAt) => ipcRenderer.invoke(meetingsChannels.importRecording, projectId, startedAt),
    cancelImport: () => ipcRenderer.invoke(meetingsChannels.cancelImport),
    onImportProgress: (listener) => on(meetingsChannels.importProgress, listener),
  },
  artifacts: {
    exportPdf: (projectId, stage, path) => ipcRenderer.invoke(artifactsChannels.exportPdf, projectId, stage, path),
    architecture: (projectId) => ipcRenderer.invoke(artifactsChannels.architecture, projectId),
    saveDiagramPositions: (projectId, positions, commit) =>
      ipcRenderer.invoke(artifactsChannels.saveDiagramPositions, projectId, positions, commit),
    saveConstitution: (projectId, rules) => ipcRenderer.invoke(artifactsChannels.saveConstitution, projectId, rules),
    exportDiagram: (projectId, format, data, view) =>
      ipcRenderer.invoke(artifactsChannels.exportDiagram, projectId, format, data, view),
    roadmap: (projectId) => ipcRenderer.invoke(artifactsChannels.roadmap, projectId),
    exportPackage: (projectId, png) => ipcRenderer.invoke(artifactsChannels.exportPackage, projectId, png),
    glossaryTerms: (projectId) => ipcRenderer.invoke(artifactsChannels.glossaryTerms, projectId),
    coverage: (projectId) => ipcRenderer.invoke(artifactsChannels.coverage, projectId),
    decideCoverage: (projectId, speeches, decision) => ipcRenderer.invoke(artifactsChannels.decideCoverage, projectId, speeches, decision),
    agenda: (projectId) => ipcRenderer.invoke(artifactsChannels.agenda, projectId),
    buildAgenda: (projectId) => ipcRenderer.invoke(artifactsChannels.buildAgenda, projectId),
    markAgendaItem: (projectId, key, done) => ipcRenderer.invoke(artifactsChannels.markAgendaItem, projectId, key, done),
    exportAgendaPdf: (projectId) => ipcRenderer.invoke(artifactsChannels.exportAgendaPdf, projectId),
    requirementsChange: (projectId) => ipcRenderer.invoke(artifactsChannels.requirementsChange, projectId),
    exportRequirementsChange: (projectId) => ipcRenderer.invoke(artifactsChannels.exportRequirementsChange, projectId),
    withdrawChange: (projectId, itemId) => ipcRenderer.invoke(artifactsChannels.withdrawChange, projectId, itemId),
    startIssueExport: (projectId) => ipcRenderer.invoke(artifactsChannels.startIssueExport, projectId),
    planIssueExport: (projectId, repository) => ipcRenderer.invoke(artifactsChannels.planIssueExport, projectId, repository),
    exportIssues: (projectId, repository, version) => ipcRenderer.invoke(artifactsChannels.exportIssues, projectId, repository, version),
    pdfTemplate: (projectId) => ipcRenderer.invoke(artifactsChannels.pdfTemplate, projectId),
    chooseLogo: () => ipcRenderer.invoke(artifactsChannels.chooseLogo),
    savePdfTemplate: (projectId, template, newLogo) => ipcRenderer.invoke(artifactsChannels.savePdfTemplate, projectId, template, newLogo),
    resetPdfTemplate: (projectId) => ipcRenderer.invoke(artifactsChannels.resetPdfTemplate, projectId),
  },
  mini: {
    open: () => ipcRenderer.invoke(miniChannels.open),
    publish: (state) => ipcRenderer.invoke(miniChannels.state, state),
    onCommand: (listener) => on(miniChannels.command, listener),
    onVisibility: (listener) => on(miniChannels.visibility, listener),
    current: () => ipcRenderer.invoke(miniChannels.current),
    onState: (listener) => on(miniChannels.state, listener),
    command: (command) => ipcRenderer.invoke(miniChannels.command, command),
    close: () => ipcRenderer.invoke(miniChannels.close),
  },
};

contextBridge.exposeInMainWorld('api', api);
