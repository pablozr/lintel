# Reserva lacrada

Casos de reserva do eval (`docs/evals/README.md`, "Sem overfitting"). Eles têm o mesmo formato dos de `evals/dataset/` e foram escritos por quem não mexe nas skills.

- Quem mexe nas skills não abre nada desta pasta.
- Rodam só para confirmar uma mudança já pronta: `npm run eval -- --etapa ata --reserva`. Com este arquivo na pasta, o relatório traz só os números e os documentos não ficam salvos.
- Quem ler um caso daqui, ou a falha dele, move o caso para `evals/dataset/` e pede outro para o lugar dele.
