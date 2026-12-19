# 0027. Perfil da máquina para dividir a CPU na passada final

Estado: aceita
Data: 2026-12-18

## Contexto
A passada final roda a transcrição (Parakeet, ADR-0026) e a separação de falantes ao mesmo tempo, cada uma com um número fixo de threads. Numa máquina boa isso basta. No Ryzen 5 5600G (12 threads), a passada de uma reunião de 30 min leva cerca de 7 min e ocupa perto de 89% da máquina. Num notebook de 8 threads, a estimativa é de 1,5 a 2,5 vezes mais tempo.

O público-alvo usa notebook com placa integrada. Ali, dois processos pesados ao mesmo tempo disputam os mesmos núcleos e a memória, e na bateria travam o resto do computador. A GPU ainda não entra: o Parakeet na CUDA falhou (ADR-0026), e a placa integrada não apareceu para o Vulkan nos testes.

## Decisão
- Na hora de rodar a passada final, o app lê a máquina por um port (`MeetingsDeps.machine`): núcleos lógicos, memória, se está na bateria e as placas de vídeo.
- Uma função pura do domínio (`planWork`) transforma essa leitura e o benchmark do small num plano: quantas threads para a transcrição, quantas para a separação de falantes e se as duas correm juntas.
  - O orçamento é de todos os núcleos menos um, ou metade deles na bateria.
  - A máquina é fraca com 4 núcleos ou menos, menos de 8 GB de memória ou o small acima de 0,3 de RTF. Na máquina fraca, as duas etapas correm uma depois da outra, cada uma com o orçamento inteiro.
  - Fora disso, as duas correm juntas: a separação de falantes fica com um terço do orçamento (de 1 a 4 threads), e a transcrição com o resto (até 8).
  - Com menos de 3 núcleos de orçamento, também corre uma etapa por vez.
- Tudo roda na CPU. As placas de vídeo só são lidas e registradas: é por esse perfil que uma GPU entraria depois, com uma ADR nova.

## Alternativas consideradas
- Threads fixas, como antes: uma máquina fraca fica travada durante a passada inteira.
- Escolher o caminho pela GPU já agora: nenhum dos motores roda na GPU de forma confiável nesta máquina, e o público-alvo quase não tem placa dedicada.
- Medir a máquina inteira num benchmark novo: o benchmark do small já existe e basta para separar a máquina lenta.

## Consequências
- Numa máquina fraca, a passada final demora mais, mas o computador continua usável.
- Na bateria, a passada usa metade dos núcleos e demora mais.
- Os limiares (4 núcleos, 8 GB, RTF 0,3) são um palpite. Precisam ser conferidos num notebook de verdade.
- O uso de CPU durante a gravação ainda não foi medido e fica fora deste plano.
