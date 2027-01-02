/**
 * Migrations em ordem. Nunca edite uma que já foi publicada: acrescente outra no fim.
 * O índice de projetos e etapas se reconstrói das pastas; jobs e sessões não (ADR-0008, ADR-0021).
 */
export const migrations: string[] = [
  `
  CREATE TABLE projects (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    dir TEXT NOT NULL,
    created_at TEXT NOT NULL,
    archived INTEGER NOT NULL DEFAULT 0
  );
  CREATE TABLE stages (
    project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    stage TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'nao-iniciada',
    PRIMARY KEY (project_id, stage)
  );
  CREATE TABLE sessions (
    id TEXT PRIMARY KEY,
    project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    stage TEXT NOT NULL,
    provider TEXT NOT NULL,
    provider_session_id TEXT,
    created_at TEXT NOT NULL
  );
  CREATE TABLE jobs (
    id TEXT PRIMARY KEY,
    type TEXT NOT NULL,
    input TEXT NOT NULL,
    state TEXT NOT NULL,
    progress REAL NOT NULL DEFAULT 0,
    checkpoint TEXT,
    attempts INTEGER NOT NULL DEFAULT 0,
    error TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE INDEX jobs_state ON jobs(state);
  `,
  // Fase 2: o chat de cada etapa. A ordem das mensagens e das sessões é a do rowid.
  `
  CREATE INDEX sessions_thread ON sessions(project_id, stage);
  CREATE TABLE runs (
    id TEXT PRIMARY KEY,
    project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    stage TEXT NOT NULL,
    session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
    provider TEXT NOT NULL,
    skill TEXT NOT NULL,
    request TEXT NOT NULL,
    state TEXT NOT NULL,
    error TEXT,
    job_id TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE INDEX runs_thread ON runs(project_id, stage, state);
  CREATE TABLE messages (
    id TEXT PRIMARY KEY,
    project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    stage TEXT NOT NULL,
    run_id TEXT REFERENCES runs(id) ON DELETE SET NULL,
    role TEXT NOT NULL,
    provider TEXT,
    text TEXT NOT NULL,
    meta TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL
  );
  CREATE INDEX messages_thread ON messages(project_id, stage);
  `,
  `
  ALTER TABLE runs ADD COLUMN model TEXT;
  ALTER TABLE runs ADD COLUMN effort TEXT;
  `,
  // Dados pessoais ocultos (ADR-0033): o que cada marcador esconde, e com qual lista a sessão começou.
  `
  CREATE TABLE redactions (
    project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    marker TEXT NOT NULL,
    entity TEXT NOT NULL,
    value TEXT NOT NULL,
    PRIMARY KEY (project_id, marker)
  );
  ALTER TABLE sessions ADD COLUMN redaction TEXT;
  `,
  // listMeetings chama latest por reunião. Lido de trás para frente, o índice
  // ordena por created_at DESC e, no empate, pelo rowid implícito também DESC.
  `
  CREATE INDEX jobs_transcricao_reuniao ON jobs (
    json_extract(input, '$.projectDir'),
    json_extract(input, '$.meetingId'),
    created_at
  ) WHERE type = 'transcricao' AND json_valid(input, 2);
  `,
  // Busca nas falas (ADR-0039): só um cache das pastas, que pode ser apagado e refeito.
  `CREATE TABLE search_meetings (
     id INTEGER PRIMARY KEY,
     project_id TEXT NOT NULL,
     meeting_id TEXT NOT NULL,
     signature TEXT NOT NULL,
     started_at TEXT NOT NULL,
     UNIQUE (project_id, meeting_id)
   );
   CREATE TABLE search_lines (
     id INTEGER PRIMARY KEY,
     meeting INTEGER NOT NULL REFERENCES search_meetings(id),
     speaker TEXT NOT NULL,
     start_ms INTEGER NOT NULL,
     text TEXT NOT NULL
   );
   CREATE INDEX search_lines_meeting ON search_lines(meeting);
   CREATE INDEX search_lines_speaker ON search_lines(speaker);
   CREATE VIRTUAL TABLE search_text USING fts5(
     text, content='search_lines', content_rowid='id', tokenize="unicode61 remove_diacritics 2"
   );
   INSERT INTO search_text (search_text, rank) VALUES ('secure-delete', 1);
   CREATE TRIGGER search_lines_insert AFTER INSERT ON search_lines BEGIN
     INSERT INTO search_text (rowid, text) VALUES (new.id, new.text);
   END;
   CREATE TRIGGER search_lines_delete AFTER DELETE ON search_lines BEGIN
     INSERT INTO search_text (search_text, rowid, text) VALUES ('delete', old.id, old.text);
   END;`,
  // Palpite privado (ADR-0054): uma linha por geração, gravada antes de perguntar, para a queda não gastar outra chamada.
  `CREATE TABLE hunch_rounds (
     run_id TEXT PRIMARY KEY REFERENCES runs(id) ON DELETE CASCADE,
     project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
     questions TEXT NOT NULL DEFAULT '[]'
   );
   CREATE INDEX hunch_rounds_project ON hunch_rounds(project_id);
   CREATE TABLE hunch_muted (project_id TEXT PRIMARY KEY REFERENCES projects(id) ON DELETE CASCADE);`,
  // A decisão que responde a cada pergunta do palpite (ADR-0054): só vale para as decisões guardadas junto.
  // `shown` é quantas perguntas foram mostradas. Nulo nas rodadas de antes, que podem ter perdido as puladas: nunca são ligadas.
  `ALTER TABLE hunch_rounds ADD COLUMN decisions TEXT;
   ALTER TABLE hunch_rounds ADD COLUMN links TEXT NOT NULL DEFAULT '[]';
   ALTER TABLE hunch_rounds ADD COLUMN shown INTEGER;`,
];
