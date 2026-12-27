# 0039. Oferecer GPU na passada final sem vocabulário

Estado: proposta
Data: 2026-12-27

## Contexto

A [0027](0027-perfil-da-maquina.md) mantém a passada na CPU. No [experimento 10WH](../../evals/10wh/README.md), uma RTX 3060 com os modelos carregados reduziu o tempo de uma reunião de 78,960 s para 5,957 s. A primeira passada levou 14,698 s na mediana. A busca com vocabulário piorou em uma amostra humana. O pacote nativo ainda é de laboratório.

## Decisão

Se aceita, esta proposta altera a 0027 apenas para quem ativar a GPU explicitamente em uma máquina compatível. Manter o Parakeet da 0026 e o TitaNet da 0028. A CPU continua como padrão. Com qualquer termo no vocabulário, decidir **antes da tokenização** pela cadeia inteira de CPU da 0035, inclusive falantes, mesmo se nenhum termo gerar tokens. Preservar o ao vivo e os checkpoints antigos.

Usar processo isolado e pacote opcional versionado. Verificar a origem, a integridade e a compatibilidade do pacote completo antes de carregar código ou modelos. Recusar caminhos fornecidos pelo projeto, variáveis de ambiente, DLLs extras e redirecionamentos. Confirmar que o provedor CUDA de fato assumiu os operadores previstos.

Se faltar pacote, driver ou memória, ou se o processo falhar, encerrar os workers de GPU e tentar uma vez a cadeia original de CPU. Descartar resultados parciais incompatíveis, preservar a última saída válida e registrar o motivo sem conteúdo da reunião. Cancelamento encerra o trabalho. Vincular checkpoints e processos ao modelo, backend e configuração. Só reutilizar um processo ocioso se os testes demonstrarem isolamento entre reuniões.

## Alternativas consideradas

- Habilitar CUDA para toda placa detectada expõe notebooks ao custo de memória e a falhas de driver.
- Usar o mesmo caminho com vocabulário altera a busca e perde acertos em fala humana.
- Manter a CPU como única opção continua viável enquanto os critérios do laboratório estiverem abertos.

## Consequências

O ganho depende da carga inicial, da versão do runtime e de mudanças nos cortes e na diarização. Há custo de distribuição, VRAM e manutenção de código nativo. A aprovação depende dos [testes de liberação](../../evals/10wh/README.md#antes-de-integrar). Até lá, nenhuma configuração do app habilita este caminho.
