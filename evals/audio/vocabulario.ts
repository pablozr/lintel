// O vocabulário do projeto (ADR-0035): a mesma reunião transcrita com e sem a lista de termos. Os
// termos são falados pelas vozes sintéticas; a fala humana do MLS, que não tem nenhum deles, mostra
// o que a lista estraga e se ela inventa termo.
import { rmSync } from 'node:fs';
import { join } from 'node:path';
import { linhaDoTempo, montarOnline, type Cena, type Fala } from './cena';
import { audiosMls, indiceMls, opus, prepararVozes, sintetizar, VOZES } from './fontes';
import { contadorDeTermos } from './metricas';
import { gravarReuniao, guardarVerdade, transcrever, type Ambiente, type Reuniao } from './pipeline';

const SEMENTE = 6;
const PAUSA_S = 1;
const TRECHOS_HUMANOS = 150;
const MAIOR_TRECHO_S = 13;

/** Como se escreve, como a voz deve pronunciar, e a frase. O modelo de voz não sabe ler sigla nem marca estrangeira. */
type Termo = [escrito: string, falado: string, frase: string];

/** O peso da ADR-0035 foi escolhido olhando para estes. */
const AJUSTE: Termo[] = [
  ['SAP', 'sápi', 'O pedido sai do @ e volta para a fila.'],
  ['Protheus', 'próteus', 'Hoje o estoque fica no @, e a gente exporta uma planilha.'],
  ['Omie', 'omiê', 'A cobrança nasce no @ todo dia primeiro.'],
  ['Bling', 'blingue', 'O @ manda a nota para o cliente.'],
  ['Jira', 'jira', 'Cada chamado vira um cartão no @ da equipe.'],
  ['Zendesk', 'zêndésque', 'O suporte responde tudo pelo @ mesmo.'],
  ['Kanastra', 'canastra', 'Quem aprova o crédito é a @, em dois dias.'],
  ['Valmont', 'valmon', 'O contrato com a @ vence em junho.'],
  ['NF-e', 'ene éfe é', 'A @ só pode ser emitida depois do pagamento.'],
  ['CNAB', 'quinábi', 'O banco devolve o @ de madrugada.'],
];
const RESERVA: Termo[] = [
  ['Totvs', 'tótus', 'O cadastro vem da @ toda noite.'],
  ['Sankhya', 'sânquia', 'A gente usa o @ para o financeiro.'],
  ['Senior', 'sênior', 'A folha roda na @ no fim do mês.'],
  ['Linx', 'línquis', 'O caixa da loja é da @ há dez anos.'],
  ['Pipefy', 'paipefai', 'O fluxo de compra está no @ desde março.'],
  ['Trello', 'trélo', 'Eu anoto as tarefas no @ do time.'],
  ['Movidesk', 'móvidésque', 'O cliente abre o chamado no @ sozinho.'],
  ['Asaas', 'azáas', 'O boleto é gerado pelo @ e chega por email.'],
  ['Iugu', 'iugú', 'A gente paga taxa para a @ em cada venda.'],
  ['Pagar.me', 'pagar mi', 'O cartão passa pela @ na hora.'],
  ['Ravena', 'ravêna', 'O projeto piloto começa na @ em agosto.'],
  ['Brasfrio', 'brasfrio', 'O frete da @ é calculado por peso.'],
  ['Nortemed', 'nortemédi', 'O convênio com a @ precisa de guia.'],
  ['Quimera', 'quiméra', 'O sistema antigo se chama @ e vai ser desligado.'],
  ['CT-e', 'cê tê é', 'O motorista só sai com o @ na mão.'],
  ['SPED', 'ispédi', 'O contador pede o @ todo ano.'],
  ['DANFE', 'dânfi', 'A loja imprime a @ para cada caixa.'],
  ['CRM', 'cê érre ême', 'O vendedor registra a visita no @ da empresa.'],
  ['ERP', 'é érre pê', 'O preço certo está no @ e não no site.'],
  ['API', 'á pê í', 'O aplicativo consulta a @ a cada minuto.'],
];

const fala = (falante: string, texto: string): Fala => ({ falante, trilha: 'sistema', texto, pausa: PAUSA_S, sobrepoe: false });

export async function vocabulario(amb: Ambiente) {
  await prepararVozes(amb.cache);
  const palavras = [...AJUSTE, ...RESERVA].map(([escrito]) => escrito);
  const lista = palavras.join(',');
  const casos = [];

  for (const [caso, termos] of Object.entries({ ajuste: AJUSTE, reserva: RESERVA })) {
    const ditas = VOZES.flatMap((voz) => termos.map(([escrito, falado, frase]) => ({ voz: voz.id, escrito: frase.replace('@', escrito), texto: frase.replace('@', falado) })));
    const clipes = sintetizar(amb.cache, amb.raiz, ditas);
    const cena = montar(amb, ditas.map((d) => fala(d.voz, d.escrito)), clipes);
    const contar = (texto: string) => {
      const ocorrencias = contadorDeTermos(texto);
      return termos.reduce((n, [escrito]) => n + Math.min(ocorrencias(escrito), VOZES.length), 0);
    };
    casos.push(comparar(amb, caso, cena, lista, (texto) => ({ certos: contar(texto), ditos: ditas.length })));
  }

  const trechos = (await indiceMls(amb.cache)).filter((t) => (t.arquivo === 'dev' || t.arquivo === 'test') && t.segundos <= MAIOR_TRECHO_S).slice(0, TRECHOS_HUMANOS);
  const audios = await audiosMls(amb.cache, trechos, amb.cache);
  const cena = montar(amb, trechos.map((t) => fala(t.falante, t.texto)), trechos.map((t) => audios.get(t.id)!));
  const lido = trechos.map((t) => t.texto).join('\n');
  const referencia = contadorDeTermos(lido);
  const inventados = (texto: string) => {
    const ocorrencias = contadorDeTermos(texto);
    return palavras.filter((termo) => ocorrencias(termo) > referencia(termo));
  };
  casos.push(comparar(amb, 'humana', cena, lista, (texto) => ({ inventados: inventados(texto) })));
  return { termos: palavras, casos };
}

const montar = (amb: Ambiente, falas: Fala[], clipes: Float32Array[]) => montarOnline(linhaDoTempo(falas, clipes), { eco: false, semente: SEMENTE, codec: (x) => opus(x, amb.cache) });

function comparar(amb: Ambiente, caso: string, cena: Cena, lista: string, medir: (texto: string) => object) {
  const projeto = join(amb.cache, 'reunioes', 'vocabulario', caso);
  rmSync(projeto, { recursive: true, force: true });
  const reuniao: Reuniao = gravarReuniao(projeto, '2026-01-05-1000', cena, 'online', true);
  const rodar = (nome: string, opcoes: string[]) => {
    const r = transcrever(amb, reuniao, `vocabulario-${caso}-${nome}`, opcoes);
    const texto = r.transcricao.segmentos.map((s) => s.texto).join('\n');
    return { wer: r.quality.wer['sistema'], segundosDeProcessamento: Math.round(r.totalMs / 1000), ...medir(texto) };
  };
  const semLista = rodar('sem', []);
  const comLista = rodar('com', ['--vocabulario', lista]);
  guardarVerdade(amb, reuniao, `vocabulario-${caso}`);
  return { caso, minutos: Math.round(cena.mic.length / 16_000 / 6) / 10, semLista, comLista };
}
