// Abre o app já buildado com LINTEL_SMOKE=1 três vezes, numa pasta de dados temporária:
// criar (projeto pela tela, git log, job derrubado no meio), reabrir (lista e job retomado)
// e reconstruir (sem o .sqlite, a lista volta das pastas). Rode `npm run build` antes.
// `npm run smoke -- agente [claude|codex|opencode]` roda o chat com o provedor de verdade
// (gasta a assinatura; fica fora do CI). `npm run smoke -- gravar` grava, derruba no meio e
// confere a recuperação. `npm run smoke -- janela` confere o layout em 1100×700 e a paleta Ctrl+K.
// `npm run smoke -- tour` passa pelas telas; com LINTEL_SMOKE_SCREENSHOT=<pasta>, captura cada uma.
// `npm run smoke -- aprovar` aprova os requisitos pela tela e confere a tag e a etapa desatualizada.
// `npm run smoke -- arquitetura` escreve uma regra, desenha um diagrama de exemplo e o exporta nos três formatos.
// `npm run smoke -- codigo-existente` liga um repositório com um .env plantado, gera e aprova o estado atual com
// o agente falso, roda o arquiteto, vê o que muda e confere que o repositório ficou igual;
// `-- codigo-existente claude` faz o mesmo com o Claude de verdade e o manda ler fora da cópia (gasta assinatura).
// `npm run smoke -- diagrama` arrasta caixas com o mouse, reabre, troca o .mmd e volta ao automático.
// `npm run smoke -- vistas` abre um sistema de 40 serviços por vistas, navega ida e volta e renomeia um serviço no .mmd.
// `npm run smoke -- roadmap` vai de uma ADR ao áudio da reunião e baixa o pacote; LINTEL_SMOKE_SAMPLE=<pasta> usa um projeto pronto.
// `npm run smoke -- copia` copia o projeto e as vozes pela tela, some com os originais, restaura e compara por hash.
// `npm run smoke -- clone` aprova, clona a pasta por um remoto local e abre o clone pela tela, sem o áudio.
// `npm run smoke -- prazo` escolhe o prazo do áudio, apaga o vencido pela tela e abre a transcrição que ficou.
// `npm run smoke -- dados` liga e desliga a ocultação de dados pessoais; `-- dados claude` também pergunta ao agente (gasta assinatura).
// `npm run smoke -- vocabulario` escreve os termos da transcrição, traz os do glossário e tira todos.
// `npm run smoke -- cobertura` descarta uma fala sem requisito, volta atrás, pede outra ao agente e abre o áudio dela.
// `npm run smoke -- pauta` monta a pauta da próxima reunião, vê uma pergunta respondida, marca uma pendência e copia.
// `npm run smoke -- mudanca` aprova os requisitos, muda dois numa segunda reunião, tira um, exporta o PDF e aprova o resto.
// `npm run smoke -- modelo` configura o modelo do PDF pela tela e confere o PDF com ele e sem ele.
// `npm run smoke -- foco` recolhe a barra, muda um projeto de grupo e pergunta antes de arquivar só com o teclado, e confere o foco. No fim, lê a conversa enquanto o agente escreve.
// `npm run smoke -- issues` aprova o roadmap e o leva a um GitHub falso, duas vezes, sem duplicar.
// `npm run smoke -- importar` importa pela tela um VTT fictício no formato de cada serviço e confere tempos e nomes.
// `npm run smoke -- importar-audio` gera um WAV, um m4a e um mp4, importa pela tela com a decodificação de verdade e cancela um longo.
// `npm run smoke -- primeiros-passos` vai do app vazio à reunião de exemplo; `-- primeiros-passos claude` também gera a ata (gasta assinatura).
// `npm run smoke -- zoom` passa pelas etapas e abas em 1280×800 e 1100×700, em 100% e 200%, e confere que nada fica cortado.
// `npm run smoke -- corrigir` conserta uma fala pela tela, confere a ata desatualizada e volta ao original.
// `npm run smoke -- rascunho` digita numa fala, mata o app sem aviso, reabre e confere o texto não salvo; também com a
// queda da tela, com a fala mudada por fora, e que salvar, cancelar, descartar e fechar descartando apagam o rascunho.
// `npm run smoke -- busca` acha uma fala pela paleta, filtra por falante e período e confere onde o áudio abriu.
// `npm run smoke -- mcp` libera o projeto para outros agentes, consulta pelo servidor MCP rodando no Electron e bloqueia de novo.
// `npm run smoke -- diarizacao-queda`, com LINTEL_SMOKE_MODELS e LINTEL_SMOKE_WAV, mata a separação de falantes
// no meio de uma gravação (só local: precisa dos modelos).
// `npm run smoke -- ao-vivo`, com LINTEL_SMOKE_LIVE, LINTEL_SMOKE_WAV e LINTEL_SMOKE_WAV_SISTEMA, transcreve dois WAVs em
// tempo real por LINTEL_SMOKE_SECONDS e mata o motor no fim (só local: precisa do modelo).
// `npm run smoke -- chamada` liga o aviso de chamada pela tela, com o registro e a notificação falsos, e confere o aviso único.
// `npm run smoke -- mini` grava, anota e para pela mini janela, com a principal minimizada.
// `npm run smoke -- o-que-perdi` resume a gravação em curso com um provedor falso, cancela, falha e para no meio de um pedido.
// `npm run smoke -- palpite` responde, pula, silencia e apaga o palpite privado com um provedor falso, e procura vazamento no disco.
// `npm run smoke -- historico` passa pelos estados das abas Histórico e Fontes: lendo, recusa, falha, zoom e a volta a uma versão.
// provedores lê os estados nas configurações. tour também troca o tema.
// Todo passo falha com erro no console de qualquer janela; o que é esperado fica em src/main/app/smoke-console.ts.
// Com LINTEL_SMOKE_APP=<Lintel.exe>, roda o app já empacotado, sem o node_modules do repositório.
// deriva usa captura REAL de microfone e sistema por LINTEL_SMOKE_SECONDS (bench:audio).
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import electronPath from 'electron';

const packaged = process.env['LINTEL_SMOKE_APP'];

const base = mkdtempSync(join(tmpdir(), 'lintel-smoke-'));
const userData = join(base, 'dados');
const projects = join(base, 'projetos');
mkdirSync(userData, { recursive: true });
writeFileSync(join(userData, 'settings.json'), JSON.stringify({ defaultRoot: projects, knownRoots: [] }));

const [only, provider = ['dados', 'primeiros-passos', 'codigo-existente'].includes(only) ? '' : 'claude'] = process.argv.slice(2);
// O padrão passa dos 60 s que a página espera por um elemento: assim o erro diz qual faltou.
// Numa máquina ocupada, LINTEL_SMOKE_TIMEOUT dá mais segundos.
const defaults = { agente: 900_000, 'diarizacao-queda': 300_000, dados: 360_000, 'primeiros-passos': 720_000, 'codigo-existente': 2_700_000 };
let checkpoint;
const timeoutMs = process.env['LINTEL_SMOKE_TIMEOUT'] ? Number(process.env['LINTEL_SMOKE_TIMEOUT']) * 1000 : (provider && Object.hasOwn(defaults, only) ? defaults[only] : ['codigo-existente', 'zoom'].includes(only) ? 300_000 : 90_000);

function run(step) {
  return new Promise((resolve) => {
    const env = { ...process.env, LINTEL_SMOKE: '1', LINTEL_SMOKE_STEP: step, LINTEL_USER_DATA: userData, LINTEL_SMOKE_PROVIDER: provider };
    delete env.ELECTRON_RUN_AS_NODE;
    if (step === 'reabrir') env.LINTEL_SMOKE_CHECKPOINT = String(checkpoint);
    const child = spawn(packaged || electronPath, packaged ? [] : ['.'], { env });
    let output = '';
    let failed = false;
    // O passo rascunho termina com o app morto no meio da edição, como numa queda de energia.
    let killed = false;
    child.stdout.setEncoding('utf8').on('data', (chunk) => {
      output += chunk;
      if (step === 'rascunho' && !killed && /^LINTEL_SMOKE .*"ok":true.*\n/m.test(output)) killed = child.kill();
    });
    child.stderr.on('data', (chunk) => process.stderr.write(chunk));
    const timer = setTimeout(() => {
      console.error(`smoke ${step}: o app não respondeu em ${timeoutMs / 1000} s`);
      failed = true;
      child.kill();
    }, timeoutMs);
    child.on('error', (error) => {
      failed = true;
      console.error(error);
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      const line = output.split('\n').find((l) => l.startsWith('LINTEL_SMOKE '));
      console.log(line ?? output);
      try {
        if (!line) throw new Error(`smoke ${step}: faltou o relatório LINTEL_SMOKE`);
        const report = JSON.parse(line.slice('LINTEL_SMOKE '.length));
        if (step === 'criar') checkpoint = report.jobCheckpoint?.done;
        resolve(!failed && (code === 0 || killed) && report.step === step && report.ok === true ? 0 : 1);
      } catch (error) {
        console.error(error);
        resolve(1);
      }
    });
  });
}

let code = 0;
const steps = only === 'gravar' ? ['gravar', 'gravar-queda', 'gravar-reabrir'] : only === 'rascunho' ? ['rascunho', 'rascunho-reabrir', 'rascunho-fechar'] : only ? [only] : ['criar', 'reabrir', 'reconstruir'];
for (const step of steps) {
  if (step === 'reconstruir')
    for (const suffix of ['', '-wal', '-shm']) rmSync(join(userData, `lintel.sqlite${suffix}`), { force: true });
  code = await run(step);
  if (step === 'rascunho-fechar' && code === 0) {
    const left = readdirSync(join(userData, 'rascunhos')).length;
    console.log(`rascunhos depois de "Descartar e fechar": ${left}`);
    if (left) code = 1;
  }
  if (code !== 0) break;
}
rmSync(base, { recursive: true, force: true });
process.exit(code);
