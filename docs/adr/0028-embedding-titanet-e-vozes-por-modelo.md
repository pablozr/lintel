# 0028. Use o TitaNet nos embeddings de falante e guarde cada voz com o seu modelo

Estado: aceita
Data: 2026-12-21

## Contexto
A ADR-0015 deixou a escolha do modelo de embedding para o eval: 3D-Speaker ou NeMo TitaNet. O app saiu com o ERes2Net base do 3D-Speaker, treinado em chinês. O público fala português, e o eval com colegas ainda não foi gravado. Para não esperar por ele, medimos com dados abertos:

- **Certas Palavras** (CC BY-NC 4.0, programa de rádio em pt-BR, 46 trechos com fronteiras do pyannote), comparando trechos de uma mesma reunião:

  | Modelo | EER | Tempo para 3.198 s de fala |
  |---|---|---|
  | TitaNet small | 11,2% | 34 s |
  | ERes2Net base | 13,9% | 103 s |
  | CAM++ advanced | 11,5% | 37 s |

- **Impressão de voz entre reuniões no Certas Palavras** (4 pessoas, 293 pares da mesma pessoa, 3.456 de pessoas diferentes): o TitaNet com 0,8 e 0,55 preenche 9,9% e pergunta em 74,1%, com 2 nomes errados. O ERes2Net com 0,75 e 0,55 preenche 13,7% e pergunta em 60,8%, com 4 nomes errados. O TitaNet com 0,75 sobe para 21,5% de preenchimento, mas com 8 nomes errados. Os erros são os dois apresentadores confundidos entre si, com trechos que provavelmente misturam vozes.
- **Calibração com 13 vozes do AMI** (`npm run calibrar:vozes`, inglês, microfone de cabeça): com o TitaNet, a mesma pessoa dá de 0,79 a 0,95 e pessoas diferentes ficam em até 0,51. Com 0,8 e 0,55, nenhum nome sai errado, 92% vêm preenchidos e 8% perguntam. Com o ERes2Net, a mesma pessoa ia de 0,68 a 0,95.

Os vetores de modelos diferentes não se comparam: o TitaNet dá 192 dimensões e o ERes2Net dá 512. As vozes já salvas em `vozes.sqlite` saíram do ERes2Net.

## Decisão
- A diarização usa o `nemo_en_titanet_small.onnx` como modelo de embedding.
- Os limiares da impressão de voz passam a 0,8 (alto) e 0,55 (dúvida).
- Cada voz salva e cada cluster guardam o modelo que tirou o vetor: `Diarizer.model`, que é o nome do arquivo sem `.onnx`. O app só compara um cluster com as vozes do mesmo modelo.
- A migração marca as vozes que já existem como do ERes2Net. Elas continuam na lista das Configurações com o aviso "modelo de voz antigo". Quando a pessoa dá o nome de novo numa reunião, a voz é trocada pela do modelo atual e a contagem de reuniões volta a 1.
- O limiar do clustering dentro da reunião continua em 0,9. Nas 5 reuniões do AMI com o TitaNet, o DER foi de 21,9% com 0,8, 21,7% com 0,85, 20,6% com 0,9 e 21,0% com 1,0. Com o ERes2Net, o 0,9 dava 20,1%.

## Alternativas consideradas
- Manter o ERes2Net: é pior em EER, três vezes mais lento e erra mais nomes entre reuniões.
- CAM++ advanced: ficou perto do TitaNet, mas um pouco atrás tanto no EER quanto no tempo.
- Converter as vozes antigas: não existe mapa entre os dois espaços. Precisaríamos do áudio original, que o app não guarda (ADR-0018).
- Apagar as vozes antigas na migração: a pessoa perderia os nomes sem aviso. Com o aviso, ela decide quando refazer cada um.
- Limiar do clustering mais baixo: no Certas Palavras o TitaNet erra menos quanto mais baixo o limiar (DER de 24,2% com 0,7, 30,3% com 0,8 e 37,6% com 0,9). No AMI, porém, o 0,7 sobe para 30,5% e o 0,8 dá 7 falantes numa reunião de 4. Os trechos do Certas têm cerca de 70 s de fala e 5 a 6 falantes cada. Com tão pouca fala por pessoa, o clustering se comporta de outro jeito, e uma reunião de verdade se parece mais com o AMI.
- Limiar alto em 0,75: preenche o dobro no Certas Palavras, mas com quatro vezes mais nomes errados. Um nome errado preenchido custa mais que uma pergunta.

## Consequências
- A separação de falantes fica cerca de três vezes mais rápida na passada final.
- Quem já tinha vozes salvas precisa dar o nome de novo uma vez por pessoa. Até lá, o app não sugere aquele nome.
- Uma troca futura de modelo segue o mesmo caminho, sem migração nova: basta o novo `Diarizer.model`.
- Com 0,8, no Certas Palavras o app pergunta mais do que preenche. Os limiares ainda dependem do conjunto de colegas em pt-BR pelo Teams (fase 3b).
- Com o 0,9, uma reunião com muita gente que fala pouco pode juntar duas pessoas num falante só, como aconteceu no Certas Palavras. Quando o número de pessoas é conhecido (`meta.yaml`), ele vale mais que o limiar. O eval com reuniões em pt-BR confere esse limiar.
- O TitaNet foi treinado em inglês. O EER no Certas Palavras mostra que ele serve para pt-BR, mas o eval com colegas pode mudar isso.
