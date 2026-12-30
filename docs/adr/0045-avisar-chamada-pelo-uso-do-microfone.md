# 0045. Avisar que uma chamada começou pelo registro de uso do microfone

Estado: aceita
Data: 2026-12-29

## Contexto
A pessoa entra na reunião e esquece de gravar. O app não tem como perguntar ao Teams ou ao Meet se há chamada, mas o Windows registra qual programa está com o microfone em `HKCU\Software\Microsoft\Windows\CurrentVersion\CapabilityAccessManager\ConsentStore\microphone`: `LastUsedTimeStop` igual a 0, com `LastUsedTimeStart` preenchido, é uso em curso. É um indício, não uma prova, e o formato não é uma API documentada.

## Decisão
- Consultar a chave com `reg.exe query /s`, pelo caminho completo do System32, sem shell, a cada 10 s, com prazo de 5 s e nunca duas consultas ao mesmo tempo. Só leitura.
- A opção vem desligada. Desligada, nada é consultado.
- Só contam programas de chamada conhecidos, comparados pelo nome inteiro do executável ou da família do pacote: Teams, Zoom, Webex, Slack, Discord, WhatsApp e os navegadores.
- Um aviso por chamada, com o estado guardado por programa: avisa quando um programa passa de livre para em uso, mesmo com outro já usando o microfone. O mesmo programa precisa ficar 30 s livre, pelas horas do registro, para o próximo uso ser outra chamada, o que cobre reconexão e troca de fone. Dois programas que começam com menos de 30 s de diferença dão um aviso só.
- O que já estava em uso quando a vigia começou fica de fora até parar. Um "em uso" de mais de 12 horas é sobra de queda.
- Enquanto o Lintel grava, não avisa. O aviso é a notificação do Windows, e clicar abre o app. O app nunca grava sozinho.

## Alternativas consideradas
- Módulo nativo para as sessões de áudio (WASAPI): mais preciso, mas traz compilação e empacotamento por uma pergunta que pode ser ignorada.
- Olhar os processos ou o título das janelas: um Teams aberto não é uma chamada, e o título muda com o idioma.
- Ouvir o microfone e procurar voz: o app passaria a escutar sem ninguém pedir.

## Consequências
- Sem dependência nova. Se o Windows mudar a chave ou uma política a bloquear, o aviso deixa de aparecer, sem erro na tela e com uma linha no log.
- Um navegador usando o microfone por outro motivo (ditado, busca por voz) também avisa.
- Programa de chamada fora da lista não avisa até entrar nela.
- Sair de uma reunião e entrar em outra em menos de 30 s, no mesmo programa, dá um aviso só.
- Um programa que solta o microfone no mudo por 30 s ou mais avisa de novo ao voltar, se o Lintel não estiver gravando.
- Ligar a opção no meio de uma troca de fone pode avisar da chamada que já estava em curso. O mesmo vale para um uso que já passava de 12 horas ao ligar, quando ele soltar e retomar o microfone.
- Uma chamada que começa durante uma gravação não avisa, mas conta para os 30 s entre programas.
- Se várias consultas seguidas falharem enquanto um programa sai de uma chamada e entra em outra, a segunda passa sem aviso: o Windows apaga a hora em que o microfone foi solto.
- Um uso que passa de 12 horas com o Lintel aberto conta como solto na hora em que passa. Se depois ele soltar e retomar o microfone sem que nenhuma consulta veja a pausa, avisa de novo.
- O registro só guarda o último uso de cada programa. Dois usos curtos entre as mesmas consultas podem render um aviso repetido, e um uso curto que ninguém viu não conta para os 30 s entre programas.
- Se o relógio do Windows voltar, uma chamada que comece perto da hora em que a anterior acabou, pelo relógio antigo, pode passar sem aviso.
- Se o Windows cair com o microfone em uso, o registro pode ficar "em uso": a próxima chamada desse programa pode passar sem aviso. Os outros programas avisam normalmente.
