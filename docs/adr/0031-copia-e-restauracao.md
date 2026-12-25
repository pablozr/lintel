# 0031. Cópia do projeto em pasta comum e vozes em arquivo cifrado

Estado: aceita
Data: 2026-12-25

Complementa a ADR-0018, que deixava o backup do áudio a cargo do usuário.

## Contexto
O áudio e as vozes ficam fora do git (ADR-0018). Se o disco falhar, nem o push do projeto os traz de volta. Copiar a pasta à mão funciona, mas ninguém confere se a cópia ficou inteira.

## Decisão
**Projeto.** "Fazer cópia" leva a pasta inteira, com áudio e `.git`, para `<destino>/<pasta> AAAA-MM-DD HHhMM/`:
- `projeto/` é igual ao original e abre sem o Lintel;
- `copia.json` lista cada arquivo com o SHA-256 e é escrito por último: sem ele, a cópia não terminou.

Cada arquivo é relido no destino e comparado. Uma cópia nunca sobrescreve outra. O app recusa copiar enquanto o projeto grava, transcreve ou tem agente trabalhando.

"Restaurar cópia" põe o projeto na pasta-raiz padrão, confere os hashes e recusa se ele ainda existe no computador.

**Vozes.** São dado biométrico e servem a todos os projetos, então não entram na cópia do projeto. Têm um arquivo próprio, só quando a pessoa pede, cifrado com a senha dela (scrypt e AES-256-GCM). O app não guarda a senha.

## Alternativas consideradas
- Um `.zip`: áudio quase não comprime, um erro no arquivo perde tudo, e a pessoa não consegue abrir um WAV direto.
- Cópia incremental: gasta menos disco, mas uma cópia passa a depender das outras.
- Cifrar também o projeto: uma senha esquecida perderia as reuniões. Quem precisa disso pode usar um disco cifrado.
- Cópia automática: exige escolher destino e hora e cuidar do disco desligado. Fica para quando alguém pedir.

## Consequências
- Cada cópia ocupa o tamanho do projeto, e as antigas só saem se a pessoa apagar.
- A cópia do projeto não é cifrada. A tela avisa.
- As conversas com o agente ficam no SQLite (ADR-0008) e não entram na cópia.
- Links dentro da pasta não são seguidos, e a tela lista os que ficaram de fora.
