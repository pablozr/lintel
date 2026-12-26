import { describe, expect, it } from 'vitest';
import { der, distancia, melhorAtribuicao, normalizar, ocorrencias, qualidade, vazamentoDeEco, type Frase, type SegmentoTranscrito } from './metricas';
import { achar, aleatorio, chirp, ruido, somar, TAXA } from './sinal';

const fala = (trilha: string, falante: string, texto: string, de: number): SegmentoTranscrito => ({
  trilha,
  falante,
  texto,
  palavras: texto.split(' ').map((_, i) => ({ inicioMs: (de + i * 0.4) * 1000, fimMs: (de + i * 0.4 + 0.3) * 1000 })),
});

describe('wer', () => {
  it('conta troca, falta e sobra sem olhar pontuação nem caixa', () => {
    expect(distancia(normalizar('Oi, tudo bem?'), normalizar('oi tudo bom aí'))).toBe(2);
  });
});

describe('melhorAtribuicao', () => {
  it('calcula cada par uma vez e mantém o primeiro empate, inclusive com cluster sem par', () => {
    let calls = 0;
    const result = melhorAtribuicao(['x', 'y', 'z'], ['A', 'B'], () => {
      calls++;
      return 1;
    });
    expect(result).toEqual({ total: 2, mapa: { y: 'A', z: 'B' } });
    expect(calls).toBe(6);
  });

  it('revisita as mesmas pessoas quando chega com pontuação maior', () => {
    const result = melhorAtribuicao(['x', 'y', 'z'], ['A', 'B'], (c, p) => {
      if (p === 'B') return c === 'z' ? 2 : 0;
      return c === 'x' ? 5 : 1;
    });
    expect(result).toEqual({ total: 7, mapa: { x: 'A', z: 'B' } });
  });
});

describe('ocorrencias', () => {
  it('conta o termo inteiro, mesmo seguido, com a pontuação dele', () => {
    expect(ocorrencias('A NF-e saiu. nf-e, NF-e!', 'NF-e')).toBe(3);
    expect(ocorrencias('Sapo e sapato.', 'SAP')).toBe(0);
  });
});

describe('der', () => {
  const verdade = [
    { falante: 'Ana', inicio: 0, fim: 10 },
    { falante: 'Bia', inicio: 10, fim: 20 },
  ];

  it('é zero quando os clusters só têm outro nome', () => {
    const r = der(verdade, [
      { falante: 'sistema:1', inicio: 0, fim: 10 },
      { falante: 'sistema:0', inicio: 10, fim: 20 },
    ]);
    expect(r.der).toBe(0);
    expect(r.mapa).toEqual({ 'sistema:1': 'Ana', 'sistema:0': 'Bia' });
  });

  it('conta como trocada a fala quando as duas viram um cluster', () => {
    expect(der(verdade, [{ falante: 'x', inicio: 0, fim: 20 }]).trocada).toBeCloseTo(50, 0);
  });

  it('conta a fala perdida e ignora o erro dentro do colar', () => {
    expect(der(verdade, [{ falante: 'x', inicio: 0, fim: 10 }]).perdida).toBeCloseTo(50, 0);
    expect(
      der(verdade, [
        { falante: 'x', inicio: 0.2, fim: 10.2 },
        { falante: 'y', inicio: 10.2, fim: 20 },
      ]).der,
    ).toBe(0);
  });
});

describe('qualidade e eco', () => {
  const verdade: Frase[] = [
    ['eu', 0, 2, 'vamos começar agora', 'mic'],
    ['Ana', 5, 7, 'pode ser sim', 'sistema'],
    ['Bia', 8, 10, 'tudo certo então', 'sistema'],
  ];

  it('mede o acerto de falante nas trilhas diarizadas', () => {
    const q = qualidade({ segmentos: [fala('sistema', 'sistema:0', 'pode ser sim', 5), fala('sistema', 'sistema:0', 'tudo certo então', 8)] }, verdade, 'online');
    expect(q.speakers['sistema']?.accuracy).toBe(50);
    expect(q.wer['sistema']?.wer).toBe(0);
    expect(q.wer['mic']?.wer).toBe(100);
  });

  it('conta como vazada a palavra dos outros que sai como Você', () => {
    const transcricao = { segmentos: [fala('mic', 'voce', 'vamos começar agora', 0), fala('mic', 'voce', 'pode ser sim', 5)] };
    expect(vazamentoDeEco(transcricao, verdade, 'eu')).toEqual({ vazadas: 3, dosOutros: 6, pct: 50 });
  });
});

describe('deriva', () => {
  it('acha o chirp no meio do ruído, na amostra certa', () => {
    const sinal = ruido(TAXA * 6, -35, 1);
    somar(sinal, chirp(), 2 * TAXA + 123, 0.3);
    const achado = achar(sinal, chirp());
    expect(achado.em).toBe(2 * TAXA + 123);
    expect(achado.destaque).toBeGreaterThan(20);
  });

  it('não se destaca num sinal sem o chirp', () => {
    expect(achar(ruido(TAXA * 6, -35, 2), chirp()).destaque).toBeLessThan(10);
  });

  it('repete a cena com a mesma semente', () => {
    expect([aleatorio(7)(), aleatorio(7)()]).toEqual([aleatorio(7)(), aleatorio(7)()]);
  });
});
