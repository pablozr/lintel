import { expect, it } from 'vitest';
import { filterCode } from './code-filter';

/** Valores falsos. Cada caso é uma forma corriqueira de deixar senha ou token no código. */
it.each([
  ['senha em português no código', 'src/db.ts', `export const senha = "Pq7!xR2mZ9";\n`],
  ['senha em português no compose', 'docker-compose.yml', 'environment:\n  DB_SENHA: Pq7xR2mZ9\n'],
  ['senha em português no script', 'run.sh', 'export DB_SENHA=Pq7xR2mZ9\n'],
  ['wp-config.php', 'wp-config.php', `<?php\ndefine( 'DB_PASSWORD', 'Pq7!xR2mZ9' );\n`],
  ['ENV do Dockerfile', 'Dockerfile', 'FROM node\nENV DB_PASSWORD=Pq7xR2mZ9\n'],
  ['DB_PASS no script', 'run.sh', 'DB_PASS=Pq7xR2mZ9\n'],
  ['pass em objeto', 'src/db.js', `connect({ user: "sa", pass: "Pq7!xR2mZ9" });\n`],
  ['constante com tipo', 'src/db.ts', `const password: string = "Pq7!xR2mZ9";\n`],
  ['YAML com comentário na linha', 'config/app.yml', 'password: Pq7xR2mZ9 # produção\n'],
  ['web.config', 'web.config', '<add key="Password" value="Pq7xR2mZ9"/>\n'],
  ['XML', 'conf/server.xml', '<password>Pq7xR2mZ9</password>\n'],
  ['Bearer fixo', 'src/api.ts', `const headers = { Authorization: "Bearer aB3dE5fG7hJ9kL1mN3pQ5rS7tU9v" };\n`],
  ['valor reserva da variável de ambiente (||)', 'src/auth.ts', `const secret = process.env.JWT_SECRET || "aB3dE5fG7hJ9kL1mN3pQ5rS7tU9v";\n`],
  ['valor reserva da variável de ambiente (??)', 'src/auth.ts', `sign(user, process.env.JWT_SECRET ?? "aB3dE5fG7hJ9kL1mN3pQ5rS7tU9v");\n`],
  ['env do Kubernetes', 'k8s/api.yml', 'env:\n  - name: DB_PASSWORD\n    value: Pq7xR2mZ9\n'],
  ['definição de tarefa em JSON', 'deploy/task.json', `{"name": "DB_PASSWORD", "value": "Pq7xR2mZ9"}\n`],
  ['item entre aspas do compose', 'docker-compose.yml', 'environment:\n  - "POSTGRES_PASSWORD=Pq7xR2mZ9"\n'],
  ['chave de API em português', 'src/api.ts', `const CHAVE_API = "Pq7!xR2mZ9";\n`],
  ['senha passada a um setter', 'src/db.java', `config.setPassword("Pq7!xR2mZ9");\n`],
  ['IDENTIFIED BY do MySQL', 'db/init.sql', `CREATE USER 'app'@'%' IDENTIFIED BY 'minhafrase';\n`],
  ['WITH PASSWORD do Postgres', 'db/init.sql', `CREATE ROLE app WITH LOGIN PASSWORD 'Pq7xR2mZ9';\n`],
  ['ALTER ROLE ... WITH PASSWORD em código', 'src/migrate.ts', `await db.query("ALTER ROLE app WITH PASSWORD 'Pq7xR2mZ9'");\n`],
  ['valor reserva de os.environ no Python', 'app.py', `key = os.environ.get("SECRET_KEY") or "Pq7!xR2mZ9"\n`],
  ['valor reserva com índice', 'src/auth.ts', `const k = process.env['API_KEY'] || 'Pq7!xR2mZ9';\n`],
  ['Kubernetes com valor entre aspas e letras', 'k8s/api.yaml', '- name: DB_SENHA\n  value: "segredoforte"\n'],
  ['valor reserva do compose', 'docker-compose.yml', 'environment:\n  POSTGRES_PASSWORD: ${DB_PASSWORD:-Pq7xR2mZ9}\n'],
  ['valor reserva do Spring', 'src/main/resources/application.yml', 'spring:\n  datasource:\n    password: ${DB_PASSWORD:Pq7xR2mZ9}\n'],
  ['reserva com hífen', 'run.sh', 'mysql -p${DB_PASSWORD-Pq7xR2mZ9}\n'],
  ['reserva sob chave sensível', 'compose.yml', 'POSTGRES_PASSWORD: "${PG:-Pq7xR2mZ9}"\n'],
  ['reserva depois de !', 'src/a.ts', 'const k = process.env.JWT_SECRET! || "Pq7xR2mZ9";\n'],
  ['Terraform', 'main.tf', '{ name = "DB_PASSWORD", value = "Pq7xR2mZ9" }\n'],
  ['Kubernetes com comentário', 'k8s/api.yaml', '- name: DB_PASSWORD # banco\n  value: Pq7xR2mZ9\n'],
  ['CREATE USER', 'db/init.sql', "CREATE USER app PASSWORD 'Pq7xR2mZ9';\n"],
  ['id-token que não é permissão', 'ci.yml', 'id-token: write-Pq7xR2mZ9\n'],
  ['JSON em várias linhas', 'task.json', '{\n  "name": "API_TOKEN",\n  "value": "Pq7xR2mZ9"\n}\n'],
])('segredo no conteúdo fica fora: %s', async (_, path, content) => {
  const { files } = await filterCode([{ mode: '100644', path }], async () => Buffer.from(content));
  expect(files).toEqual([]);
});
