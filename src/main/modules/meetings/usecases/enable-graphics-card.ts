import type { GraphicsCardStatus } from '../../../../shared/contracts';
import type { MeetingsDeps } from '../ports';
import { downloadVoiceModels } from './download-voice-models';
import { readGraphicsCard } from './read-graphics-card';

/**
 * O clique de "Baixar e usar": liga a opção e baixa os modelos da placa. Volta na hora; a tela acompanha
 * pelo `readGraphicsCard`. Depois de uma falha, pedir de novo dá outra chance à placa.
 */
export async function enableGraphicsCard(deps: MeetingsDeps): Promise<GraphicsCardStatus> {
  deps.graphicsCard.enable();
  await downloadVoiceModels(deps);
  return readGraphicsCard(deps);
}
