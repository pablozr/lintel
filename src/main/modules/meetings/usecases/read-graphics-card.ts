import type { GraphicsCardStatus } from '../../../../shared/contracts';
import { candidateCard, enabledCard, fastEnough, NO_OFFER, type CardInfo } from '../domain/graphics-card';
import type { MeetingsDeps } from '../ports';
import { meetingInProgress } from './meeting-in-progress';
import { missingModels } from './read-voice-models';

/**
 * Se vale oferecer a placa de vídeo, ou como ela está depois de ligada (ADR-0039). A oferta só sai
 * depois de um teste curto na própria placa, com o modelo de voz que já está no disco: nada é baixado.
 */
export async function readGraphicsCard(deps: MeetingsDeps): Promise<GraphicsCardStatus> {
  const { graphicsCard, modelDownload } = deps;
  if (graphicsCard.enabled()) return enabledCard(modelDownload.current, graphicsCard.failure());
  if (!(await canTest(deps))) return NO_OFFER;
  // Guardado enquanto o app está aberto: a tela pergunta mais de uma vez, e o teste leva alguns segundos.
  graphicsCard.approved ??= approvedCard(deps);
  const card = await graphicsCard.approved;
  if (!card) return NO_OFFER;
  return { ...NO_OFFER, state: 'oferta', name: card.name, downloadBytes: await graphicsCard.missingBytes() };
}

/** O teste espera os modelos de voz e não disputa a máquina com uma gravação ou transcrição. */
async function canTest(deps: MeetingsDeps): Promise<boolean> {
  if (deps.modelDownload.current?.running) return false;
  const missing = await missingModels(deps);
  if (missing.some((bytes) => bytes > 0)) return false;
  for (const dir of deps.projectDirs()) if (await meetingInProgress(deps, dir)) return false;
  return true;
}

async function approvedCard({ graphicsCard }: MeetingsDeps): Promise<CardInfo | null> {
  try {
    const card = candidateCard(await graphicsCard.list());
    if (!card) return null;
    return fastEnough(await graphicsCard.test()) ? card : null;
  } catch (error) {
    // Uma placa que não abre ou erra a conta não é problema de quem usa: o processador continua fazendo tudo.
    console.error(`Placa de vídeo reprovada no teste: ${error instanceof Error ? error.message : String(error)}`);
    return null;
  }
}
