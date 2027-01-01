let latest = 0;

/** Se o último pedido de agora continua sendo o último: quem espera uma resposta confere antes de mudar a tela. */
export function stillLast(): () => boolean {
  const mine = latest;
  return () => mine === latest;
}

/** Um pedido da pessoa para ir a outro lugar, ou desistir: vale o último, para tela, etapa, projeto e reunião. */
export function click(): () => boolean {
  latest++;
  return stillLast();
}
