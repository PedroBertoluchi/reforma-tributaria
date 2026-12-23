import { guardar, porId } from "./pagina";

const NOMES = { auto: "automático", claro: "claro", escuro: "escuro" } as const;
const SEQUENCIA = { auto: "claro", claro: "escuro", escuro: "auto" } as const;

type Tema = keyof typeof NOMES;

function temaAtual(): Tema {
  const tema = document.documentElement.dataset["tema"];
  return tema === "claro" || tema === "escuro" ? tema : "auto";
}

export function ligarTema(calculadora: HTMLElement): void {
  const botao = porId<HTMLButtonElement>("tema");

  const aplicar = (tema: Tema): void => {
    if (tema === "auto") delete document.documentElement.dataset["tema"];
    else document.documentElement.dataset["tema"] = tema;
    calculadora.setAttribute("tema", tema);
    botao.textContent = "Tema: " + NOMES[tema];
  };

  botao.addEventListener("click", () => {
    const tema = SEQUENCIA[temaAtual()];
    aplicar(tema);
    guardar("tema", tema);
  });
  aplicar(temaAtual());
}
