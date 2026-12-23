const DURACAO_DO_AVISO = 2000;
const conteudosOriginais = new WeakMap<HTMLButtonElement, ChildNode[]>();

async function escreverNaAreaDeTransferencia(texto: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(texto);
    return true;
  } catch {
    return false;
  }
}

export async function copiar(botao: HTMLButtonElement, texto: string): Promise<void> {
  const conteudo = conteudosOriginais.get(botao) ?? [...botao.childNodes];
  conteudosOriginais.set(botao, conteudo);
  if (await escreverNaAreaDeTransferencia(texto)) {
    botao.style.flex = "0 0 " + botao.getBoundingClientRect().width + "px";
    botao.textContent = "Copiado";
  } else botao.textContent = "Não deu para copiar";
  setTimeout(() => {
    botao.replaceChildren(...conteudo);
    botao.style.flex = "";
  }, DURACAO_DO_AVISO);
}
