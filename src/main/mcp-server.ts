/**
 * O servidor MCP (ADR-0044): um processo à parte, que o agente de fora inicia e com quem fala por stdio. Nada
 * de `console.log` aqui: a saída padrão é do protocolo.
 */
import { serveStdio } from '@modelcontextprotocol/server/stdio';
import { createMcpServer, openAppData } from './modules/mcp';

// Um aviso da biblioteca de YAML cita a linha do arquivo, sem a máscara, e o agente pode guardar a saída de erro.
process.removeAllListeners('warning');

const userData = process.env['LINTEL_USER_DATA'];
if (!userData) {
  console.error('Falta LINTEL_USER_DATA, a pasta de dados do Lintel. Copie o comando de novo em Configurações.');
  process.exit(1);
}
void serveStdio(() => createMcpServer(() => openAppData(userData)));
