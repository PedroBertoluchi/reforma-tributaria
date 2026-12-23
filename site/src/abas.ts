import { porId } from "./pagina";

const painelDa = (aba: HTMLElement): HTMLElement => porId(aba.getAttribute("aria-controls") ?? "");

function posicaoPorTecla(tecla: string, atual: number, total: number): number | undefined {
  switch (tecla) {
    case "ArrowRight":
      return (atual + 1) % total;
    case "ArrowLeft":
      return (atual - 1 + total) % total;
    case "Home":
      return 0;
    case "End":
      return total - 1;
    default:
      return undefined;
  }
}

export function ligarAbas(aoEscolher: (painel: HTMLElement) => void): void {
  const abas = [...document.querySelectorAll<HTMLButtonElement>('[role="tab"]')];

  const escolher = (escolhida: HTMLButtonElement): void => {
    for (const aba of abas) {
      const marcada = aba === escolhida;
      aba.setAttribute("aria-selected", String(marcada));
      aba.tabIndex = marcada ? 0 : -1;
      painelDa(aba).hidden = !marcada;
    }
    aoEscolher(painelDa(escolhida));
  };

  for (const [posicao, aba] of abas.entries()) {
    aba.addEventListener("click", () => escolher(aba));
    aba.addEventListener("keydown", (evento) => {
      const destino = abas[posicaoPorTecla(evento.key, posicao, abas.length) ?? -1];
      if (!destino) return;
      evento.preventDefault();
      escolher(destino);
      destino.focus();
    });
  }
}
