# 0041. O modelo do PDF mora na pasta do projeto e só muda a apresentação

Estado: aceita
Data: 2026-12-29

Complementa a ADR 0008, a 0011, a 0016, a 0020 e a 0037.

## Contexto
A empresa que entrega os requisitos quer o documento no formato dela: nome, logotipo, cor, rodapé, capa e a ordem das seções. O conteúdo é o que o cliente aprova, e o eval de requisitos mede o que o agente escreve. Nenhum dos dois pode mudar por causa da aparência.

## Decisão
- O modelo é `modelo/documento.yaml` mais o logotipo, versionados no git do projeto. Fica fora do escopo de escrita de toda etapa, e um commit em `modelo/` não conta como versão de etapa nem derruba aprovação.
- Todos os campos são opcionais: `empresa`, `logotipo`, `cor`, `capa`, `rodape` e `secoes`. Não há HTML nem CSS livres: o texto é escapado, a cor é `#rrggbb` e o logotipo é PNG ou JPEG de até 1 MB, conferido pelos primeiros bytes, embutido no PDF e lido só de dentro de `modelo/`.
- Sem o arquivo, o HTML do PDF é o de antes, byte a byte.
- Modelo inválido ou com campo que o app não conhece faz a exportação falhar, e o app não salva por cima. Cair no padrão em silêncio entregaria ao cliente um documento diferente do combinado.
- Seção não citada continua no documento, depois das citadas. Seção oculta é listada como omitida na capa, ou no cabeçalho quando não há capa.
- Versão, data, aprovação e commit aparecem sempre.
- Vale para o PDF de requisitos, o do pacote dos devs e o de mudança. O de mudança ignora `secoes`, porque precisa mostrar a mudança inteira.
- Edição feita à mão em `modelo/` é guardada num commit antes de a tela gravar por cima ou voltar ao padrão. Os commits da tela levam só `modelo/`; o que já estava no `git add` continua lá.
- Se o `.gitignore` cobre a pasta, o `documento.yaml` ou um logotipo que o app apagaria ou gravaria, a tela recusa e não mexe nos arquivos: sem versão no git, não haveria como recuperar.
- A pasta se chama `modelo`, em minúsculas, e não pode ter link ou junção em nenhum nível. Fora disso, exportar e abrir o diálogo dão erro, em vez de cair no padrão.
- O `documento.yaml` é lido como UTF-8; outra codificação é recusada.
- A cópia com dados ocultos (ADR-0033) não leva `modelo/`: o agente não precisa dele.

## Alternativas consideradas
- Modelo em HTML ou CSS do usuário: cobre qualquer formato, mas deixa esconder a aprovação ou um requisito e carregar conteúdo de fora.
- Modelo nas preferências do app: não acompanharia o projeto em outra máquina.
- Modelo em Word (`.docx`): exige converter e uma dependência nova.
- Preservar os campos desconhecidos ao salvar: mais código para um caso raro. Recusar e dizer qual campo é mais simples.

## Consequências
- O hash do commit na capa identifica o conteúdo do documento, não a aparência. Duas exportações da mesma versão podem sair diferentes se o modelo mudou entre elas; o histórico de `modelo/` diz qual valia em cada data.
- Salvar pela tela reescreve o YAML e perde os comentários feitos à mão. O texto anterior continua no git.
- Seção renomeada em `requisitos.md` deixa de casar com o modelo: aparece com o nome novo, no fim.
