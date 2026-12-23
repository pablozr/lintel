# 0029. Confira o dono de cada turno com o embedding da fala inteira, depois do clustering

Estado: aceita
Data: 2026-12-23

## Contexto
O sherpa-onnx agrupa pedaços curtos de voz (ADR-0015). Um pedaço curto dá um embedding instável, e com o limiar de 0,9 (ADR-0028) ele erra de dois jeitos:

- manda uma fala inteira para outra pessoa;
- junta duas vozes parecidas num falante só.

No bench de áudio de 2026-12-21 isso reprovou duas cenas: 88% de acerto de falante na chamada de 3 pessoas (meta de 90%) e 67,6% e 74,9% num grupo da segunda reunião. Na cena presencial, 4 pessoas viraram 3. Baixar o limiar não resolve: no AMI, 0,8 já dá 7 falantes numa reunião de 4 (ADR-0028).

## Decisão
Depois do clustering, o app tira o embedding da **fala inteira** de cada turno e faz duas correções (`meetings/domain/refine-speakers.ts`):

1. **Troca de dono.** O turno vai para a voz mais parecida com ele, se ela ganhar da atual por mais de 0,1. Não vai para quem já fala por cima dele no mesmo instante.
2. **Separação.** Cada falante é partido em duas metades (2-means). Se as vozes médias delas tiverem similaridade abaixo de 0,6 e cada metade tiver pelo menos 15 s e 2 turnos, são duas pessoas. Quando o número de falantes foi informado, esse passo não roda.

Só turnos de 1,5 s ou mais desenham a voz de um falante. Os centroides da impressão de voz usam os mesmos embeddings, já com os donos corrigidos.

## Medições
DER sem tolerância nas bordas (*collar*), médias por fala. O DER é a parte do tempo de fala com o dono errado, perdida ou inventada.

| Conjunto | Antes | Depois |
|---|---|---|
| AMI, 5 reuniões de 4 pessoas (inglês) | 20,65% | 20,00% |
| Certas Palavras (rádio, pt-BR) | 38,80% | 34,85% |
| Bench: chamada de 3 pessoas | 22,8% | 7,1% |
| Bench: presencial, 4 pessoas | 21,7%, 3 falantes | 6,5%, 4 falantes |
| Bench: grupo 3, 1ª e 2ª reunião | 37,9 e 32,0%, uma pessoa a menos | 6,5 e 8,5%, número certo |

**Os limiares foram escolhidos olhando as cenas da tabela**, então esses ganhos são otimistas. Depois de fixados, rodaram em 6 cenas que não entraram na escolha (chamada de 2 pessoas, grupos 1 e 2 nas duas reuniões, grupo 4 na primeira). Nenhuma piorou, o número de falantes continuou certo em todas e o DER caiu até 1,5 ponto. Isso prova que a segunda passada não estraga o que estava bom. Não prova o tamanho do ganho, porque nenhuma dessas cenas tinha duas vozes juntadas.

## Alternativas consideradas
- Baixar o limiar do clustering: conserta as cenas do bench e quebra o AMI em falantes demais.
- Separar com 8 s por metade, em vez de 15: partiu errado uma reunião do AMI.
- Trocar o modelo de diarização (pyannote community-1, Sortformer): pode render mais, mas é outra dependência e outra conversão. Fica no backlog.
- Pedir sempre o número de pessoas: é a melhor informação, e continua valendo quando existe. O app não pode depender dela.

## Consequências
- O app tira um embedding por turno, em vez de até 30 por falante. O custo cresce com o número de turnos.
- Duas reuniões pioraram: a TS3003a foi de 11,0 para 11,3%, e a IS1009a passou de 5 para 6 falantes (são 4), embora o DER dela tenha caído de 30,9 para 28,9%.
- Uma pessoa com a voz muito diferente em parte da reunião (outro microfone, voz de telefone) pode virar duas. A tela já deixa dar o mesmo nome às duas.
- Trocar o modelo de embedding obriga a medir de novo o 0,1 e o 0,6.
- Os limiares ainda precisam do conjunto de reuniões reais em pt-BR (fase 3b).
