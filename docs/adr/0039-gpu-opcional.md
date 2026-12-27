# 0039. Placa de vídeo opcional na passada final

Estado: proposta
Data: 2026-12-27

## Contexto

A [0026](0026-passada-final-parakeet.md) e a [0027](0027-perfil-da-maquina.md) põem a passada final inteira na CPU. Uma reunião de 6,6 minutos leva 46 s em um Ryzen 5600G livre, e mais de um minuto com outro programa aberto. Muitos PCs têm uma placa de vídeo parada nessa hora. As medições estão em [evals/10wh](../../evals/10wh/README.md).

## Decisão

Uma opção nas configurações, **desligada por padrão**, põe na placa de vídeo o encoder do Parakeet e o modelo de voz (TitaNet). O resto fica na CPU.

- **DirectML, pelo `onnxruntime-node` oficial.** É a camada de GPU do Windows: atende AMD, Intel e NVIDIA, sem instalar CUDA.
- **Com a opção ligada, o modelo de fala é o Parakeet v3 afinado em português do Brasil** (TAGARELA, CC-BY-4.0), com 1,26 GB baixados à parte. O modelo de voz é o mesmo da [0028](0028-embedding-titanet-e-vozes-por-modelo.md), então as vozes salvas continuam valendo.
- **Cada motor roda no seu `utilityProcess`.** O processo principal nunca carrega o `onnxruntime-node`.
- **O encoder é dividido em duas metades**, geradas na máquina do usuário a partir do modelo baixado, para abrir e trabalhar em paralelo.
- **Ao abrir, a placa prova que acerta.** O app compara a saída dela com uma referência da CPU e mede a velocidade. Um driver com defeito não dá erro: devolve números errados, e o texto sairia inventado.
- **Qualquer falha volta para a CPU** e a placa fica de fora até o app reabrir: download, memória, queda, travamento, resultado errado ou lentidão. Um cancelamento não é falha.
- **Com vocabulário no projeto, a fala é transcrita na CPU**, porque a busca da [0035](0035-vocabulario-do-projeto.md) só existe lá. Com redução de ruído, os falantes também ficam na CPU.

## Alternativas consideradas

- **CUDA** foi medido primeiro: só atende NVIDIA e exigiria compilar e distribuir código nativo próprio.
- **Ligar sozinho quando houver placa** surpreenderia com 1,26 GB de download e uso de memória de vídeo.
- **Whisper Large ou votação entre modelos** erra menos em alguns áudios, mas custa de duas a três inferências.
- **Ficar só na CPU** continua sendo o padrão.

## Consequências

- O instalador cresce com os binários do ONNX Runtime para Windows x64.
- O modelo afinado escreve números por extenso com mais frequência ("mil e novecentos").
- Se outro programa ocupar a placa, a passada fica mais lenta: de 4,5 s para até 23 s na reunião medida.
- Se a placa falhar no meio de uma reunião, as janelas já prontas ficam com o modelo afinado e as seguintes com o original.
- O DirectML usa a primeira placa do Windows. Em notebook com duas, pode ser a integrada: se for lenta demais, o app volta para a CPU.
