# 0001. Montar todas as telas em uma única aplicação Django

Estado: aceita  
Data: 2026-12-22

## Contexto

A clínica tem quatro agendas, e as telas pedidas são formulários e listas. O paciente marca pelo navegador do celular, sem instalar aplicativo (RF-01). A maioria dos pacientes tem de 60 a 70 anos, e a clínica pediu letra grande. Pagamento, prontuário e integração com convênios ficam fora do sistema (RN-10, RN-11, RN-12). Os requisitos não dizem a linguagem. A arquitetura supõe que quem vai desenvolver aceita Python. A largura de 360 px e a letra de 18 px ainda serão confirmadas pela clínica (PA-14).

## Decisão

Uma aplicação Django 5.2 LTS monta no servidor o HTML das telas do paciente e da equipe. Todas as regras de marcação, falta e guia ficam nela. As telas do link são feitas para 360 px de largura, sem rolagem lateral nem zoom, e nenhum texto delas tem menos de 18 px. A agenda da recepção mostra os quatro fisioterapeutas do mesmo dia em uma única tela.

## Alternativas consideradas

- Aplicativo de celular baixado na loja: O RF-01 pede uso no navegador, sem instalação.
- Interface em JavaScript separada de uma API: Cria duas partes para manter, e nenhuma tela pedida precisa disso.
- Microsserviços: O custo de operar vários serviços não se paga num sistema deste tamanho.
- Ruby on Rails: Atende de forma parecida. O Django ganhou por trazer usuários, grupos e permissões prontos. Se a equipe dominar Ruby, a troca é razoável.

## Consequências

- Há um só código para manter, com login, permissões e suporte às restrições do PostgreSQL já no Django.
- Cada ação recarrega a página ou parte dela, então a agenda da recepção não se atualiza sozinha.
- Se a aplicação parar, param as telas do paciente e as da equipe. A recepção deve ter a agenda do dia impressa.
- Nenhuma tela pode ter campo de prontuário, e nenhuma tela do link pode pedir pagamento ou dados de cartão.
- Se a PA-14 trouxer outros tamanhos, mudam os estilos das telas do link, não a aplicação única.

## Origem

Decisão D-01 da arquitetura.

**RF-01.** Quando o paciente abrir o link de agendamento, o sistema deve mostrar a tela de marcação no navegador do celular, sem pedir a instalação de aplicativo.

> Marina: "É, faz mais sentido. Esquece o aplicativo de loja, então. Vamos de link."

Marina, reunião 2026-01-12-1000 `01:43`

**RF-10.** O sistema deve permitir que a recepção digite a guia do convênio com o número de sessões autorizadas.

> Marina: "Não, não, isso nem pensar, cada convênio é um sistema diferente. A recepção digita a guia, como já faz hoje."

Marina, reunião 2026-01-12-1000 `05:09`

**RF-13.** O sistema deve mostrar à recepção a agenda dos quatro fisioterapeutas no mesmo dia, em uma única tela.

> Marina: "Ah, e a Joana precisa ver a agenda dos quatro no mesmo dia, numa tela só. Hoje ela tem quatro cadernos abertos."

Marina, reunião 2026-01-12-1000 `06:03`

**RNF-01.** As telas do link devem funcionar no celular.

> Marina: "Mas tem que funcionar bem no celular, viu? Quase todo mundo vai abrir pelo celular. E letra grande, por favor."

Marina, reunião 2026-01-12-1000 `01:48`

**RNF-02.** As telas do link devem usar letra grande.

> Marina: "Mas tem que funcionar bem no celular, viu? Quase todo mundo vai abrir pelo celular. E letra grande, por favor."

Marina, reunião 2026-01-12-1000 `01:48`

**RNF-03.** As telas do link devem caber em celular com tela de 360 px de largura.

Inferido: nenhuma fala o sustenta, ver as perguntas em aberto dos requisitos.

**RNF-04.** O texto das telas do link deve ter no mínimo 18 px.

Inferido: nenhuma fala o sustenta, ver as perguntas em aberto dos requisitos.

**RN-10.** O pagamento é feito na recepção, no cartão ou no Pix, fora do sistema.

> Marina: "Pensei nisso, mas não. O pagamento continua na recepção, no cartão ou no Pix, como é hoje. Não quero mexer nisso agora."

Marina, reunião 2026-01-12-1000 `06:19`

**RN-11.** O sistema não se integra aos sistemas dos convênios.

> Marina: "Não, não, isso nem pensar, cada convênio é um sistema diferente. A recepção digita a guia, como já faz hoje."

Marina, reunião 2026-01-12-1000 `05:09`

**RN-12.** O prontuário do paciente fica no outro sistema que a clínica já usa.

> Marina: "Prontuário a gente já tem outro sistema, não precisa."

Marina, reunião 2026-01-12-1000 `06:31`

_Gerado pelo Lintel de adrs.yaml._
