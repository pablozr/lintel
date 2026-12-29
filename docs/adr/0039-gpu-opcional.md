# 0039. Placa de vídeo opcional na passada final

Estado: proposta
Data: 2026-12-27

## Contexto

A [0026](0026-passada-final-parakeet.md) e a [0027](0027-perfil-da-maquina.md) põem a passada final inteira na CPU. Uma reunião de 6,6 minutos leva 46 s em um Ryzen 5600G livre, e mais de um minuto com outro programa aberto. Muitos PCs têm uma placa de vídeo parada nessa hora. As medições estão em [evals/10wh](../../evals/10wh/README.md).

## Decisão

Uma opção, **desligada até a pessoa aceitar**, põe na placa de vídeo o encoder do Parakeet e o modelo de voz (TitaNet). O resto fica na CPU.

- **O app descobre sozinho se vale oferecer.** Ele lê no registro do Windows a memória de cada placa e, se alguma tem 6 GB ou mais, roda nela um lote do modelo de voz que já está no disco. A conta precisa bater com a da CPU e levar até 200 ms. Nada é baixado para isso, e o teste espera se houver gravação ou transcrição em andamento.
- **A oferta aparece na tela inicial, e um clique liga e baixa.** "Agora não" vale para sempre naquele PC; a opção continua nas configurações.
- **Na bateria, a passada usa a CPU**, porque a placa a esvazia depressa. Vale para as reuniões que começarem a ser processadas assim.

- **DirectML, pelo `onnxruntime-node` oficial.** É a camada de GPU do Windows: atende AMD, Intel e NVIDIA, sem instalar CUDA.
- **Com a opção ligada, o modelo de fala é o Parakeet v3 afinado em português do Brasil** (TAGARELA, CC-BY-4.0), com 1,26 GB baixados à parte. O modelo de voz é o mesmo da [0028](0028-embedding-titanet-e-vozes-por-modelo.md), então as vozes salvas continuam valendo.
- **Cada motor roda no seu `utilityProcess`.** O processo principal nunca carrega o `onnxruntime-node`.
- **O encoder é dividido em duas metades**, geradas na máquina do usuário a partir do modelo baixado, para abrir e trabalhar em paralelo.
- **Ao abrir, a placa prova que acerta.** O app compara a saída dela com uma referência da CPU e mede a velocidade. Um driver com defeito não dá erro: devolve números errados, e o texto sairia inventado.
- **Os números saem em algarismos.** O modelo afinado escreve "dois mil e vinte e cinco"; o app grava "2025". Até dez, e quando a leitura é ambígua, fica como foi dito. A regra (`meetings/domain/spoken-numbers.ts`) só vale para a placa: o modelo da CPU já escreve algarismos.
- **Um grupo de vozes com mais de uma pessoa é partido** antes de montar os turnos. O limiar frouxo da 0028 pode juntar quatro pessoas num grupo só, e a segunda passada da [0029](0029-segunda-passada-da-diarizacao.md) não desfaz isso. O app reagrupa cada grupo pela semelhança média (0,55) e separa quem tem 15 s de fala ou mais. As regras da 0028 e da 0029 continuam iguais.
- **Qualquer falha volta para a CPU** e a placa fica de fora até o app reabrir: download, memória, queda, travamento, resultado errado ou lentidão. Um cancelamento não é falha.
- **Com vocabulário no projeto, a fala é transcrita na CPU**, porque a busca da [0035](0035-vocabulario-do-projeto.md) só existe lá. Com redução de ruído, os falantes também ficam na CPU.

## Alternativas consideradas

- **CUDA** foi medido primeiro: só atende NVIDIA e exigiria compilar e distribuir código nativo próprio.
- **Ligar sozinho quando houver placa** surpreenderia com 1,26 GB de download e uso de memória de vídeo. Por isso o app detecta e testa sozinho, mas pergunta antes.
- **Decidir pelo nome da placa** exigiria manter uma lista. O teste mede a placa e o driver de cada PC.
- **Ir para a CPU quando a placa estiver ocupada** foi descartado pela medição: ocupada, ela ainda foi mais rápida que a CPU. Uma lentidão extrema já cai na regra de falha.
- **Whisper Large ou votação entre modelos** erra menos em alguns áudios, mas custa de duas a três inferências.
- **Ficar só na CPU** continua sendo o padrão.

## Consequências

- O instalador cresce com os binários do ONNX Runtime para Windows x64.
- A regra dos números pode errar numa lista dita sem pausa ou num número que a pessoa queria por extenso.
- A separação de vozes juntadas só existe na placa. Na CPU quem agrupa é o sherpa-onnx, e a mesma reunião ainda pode sair com pessoas a menos.
- Partir grupos também pode criar um falante a mais: aconteceu em 3 das 16 reuniões do AMI.
- Se outro programa ocupar a placa, a passada fica mais lenta: de 4,5 s para até 23 s na reunião medida.
- Se a placa falhar no meio de uma reunião, as janelas já prontas ficam com o modelo afinado e as seguintes com o original.
- O DirectML usa a primeira placa do Windows. Em notebook com duas, pode ser a integrada: ela não passa no teste, e a oferta não aparece mesmo havendo uma placa boa.
- O limite de 200 ms saiu de uma placa e um processador só (46 ms e 1.086 ms). Precisa ser revisto com outras máquinas.
