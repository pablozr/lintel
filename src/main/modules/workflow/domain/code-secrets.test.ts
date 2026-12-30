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
])('segredo no conteúdo fica fora: %s', async (_, path, content) => {
  const { files } = await filterCode([{ mode: '100644', path }], async () => Buffer.from(content));
  expect(files).toEqual([]);
});
