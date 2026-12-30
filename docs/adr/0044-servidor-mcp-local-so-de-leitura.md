# 0044. Outros agentes leem os projetos liberados por um servidor MCP local, só de leitura

Estado: aceita
Data: 2026-12-29

Complementa a ADR 0017 e a 0033.

## Contexto
O agente que escreve o código, em outro repositório, precisa saber o que foi pedido e por que se decidiu assim. Os documentos e as falas já estão no disco, mas abrir as pastas direto daria acesso a todos os projetos, sem ocultação.

## Decisão
- Servidor MCP por stdio, sem porta de rede: um processo que o agente inicia, com o executável do próprio Lintel e `ELECTRON_RUN_AS_NODE=1`. Funciona com o app aberto ou fechado e não toma a trava de instância única.
- Quatro ferramentas, todas de leitura: `listar_projetos`, `buscar_requisitos`, `buscar_decisoes` e `buscar_falas`. Nenhuma recebe caminho de arquivo.
- Vem desligado. A liberação é por projeto e fica só no `settings.json` desta máquina: um projeto clonado ou restaurado não chega liberado. A lista é relida a cada chamada. Antes do primeiro, a pessoa aceita o aviso de que o texto vai para o provedor daquele agente.
- O banco é aberto em modo só leitura, sem migrations. Versão diferente da do servidor é erro.
- Projeto que oculta dados (ADR-0033) sai mascarado em tudo, e a busca compara o texto já mascarado. Marcadores novos ficam na memória.
- As falas são lidas das pastas, e não do índice da ADR-0039, que só é acertado com o app aberto.

## Alternativas consideradas
- Servidor HTTP dentro do app: abre uma porta, pede autenticação e só responde com o app aberto.
- Marcar a liberação no `projeto.yaml`: viajaria no git e na cópia, liberando o projeto em outra máquina sem ninguém pedir.
- Usar o índice FTS: pode estar velho, e mascarar depois da busca deixaria a consulta confirmar um nome escondido.
- O app gravar a configuração do Claude Code: mexer na configuração de outro programa fica com a pessoa, que cola o comando.

## Consequências
- O texto consultado sai da máquina pelo provedor do agente externo; o app não controla o que ele faz com isso.
- O comando aponta para o executável instalado: mudar a pasta de instalação pede copiar de novo. Um servidor aberto usa o executável enquanto o agente estiver rodando, o que pode atrapalhar a atualização do app.
- A leitura pode deixar `lintel.sqlite-wal` e `lintel.sqlite-shm`, os arquivos auxiliares do SQLite, na pasta de dados. O conteúdo do banco não muda.
- Os avisos do Node são calados no servidor: o da biblioteca de YAML cita a linha do arquivo sem máscara.
- Um marcador criado só na consulta pode mudar de número entre chamadas.
- Restaurar ou clonar na mesma máquina um projeto que já tinha sido liberado (mesmo id) mantém a liberação.
- Cada chamada relê as pastas do projeto; o custo cresce com o número de reuniões.
