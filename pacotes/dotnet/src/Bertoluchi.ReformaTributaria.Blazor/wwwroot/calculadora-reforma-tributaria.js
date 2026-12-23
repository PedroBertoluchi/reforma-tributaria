import "./componente/index.js";

export function ligar(elemento, referencia, tamanhoMaximo) {
  const codificador = new TextEncoder();
  const cabe = (detalhe) => codificador.encode(JSON.stringify([detalhe])).length <= tamanhoMaximo;
  const enviar = (calculo) => {
    const { entrada, saida, resumo } = calculo ?? {};
    let detalhe = JSON.stringify({ entrada, saida, resumo });
    if (!cabe(detalhe)) detalhe = JSON.stringify({ resumo, detalheCortado: true });
    if (cabe(detalhe)) referencia.invokeMethodAsync("ReceberCalculo", detalhe).catch(() => {});
  };
  const ouvinte = (evento) => enviar(evento.detail);
  elemento.addEventListener("calculo", ouvinte);
  const atual = elemento.ultimoCalculo?.();
  if (atual?.saida || atual?.resumo?.percentual) enviar(atual);
  return { desligar: () => elemento.removeEventListener("calculo", ouvinte) };
}
