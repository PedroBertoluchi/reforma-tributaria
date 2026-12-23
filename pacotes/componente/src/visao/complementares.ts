import type { Avaliacao } from "../avaliacao/avaliar.js";
import { notasDoRodape, type Nota } from "../avaliacao/observacoes.js";
import { criar, textoDaNota } from "./dom.js";

export class Complementares {
  readonly elemento: HTMLElement;
  readonly #lista = criar("ul");
  readonly #doRodape: Nota[];

  constructor(hoje: string) {
    this.#doRodape = notasDoRodape(hoje);
    this.elemento = criar(
      "section",
      { class: "complementares" },
      criar("h2", { class: "rotulo" }, "Informações complementares"),
      this.#lista,
    );
  }

  desenhar(avaliacao: Avaliacao): void {
    const daConta = avaliacao.tipo === "calculada" ? avaliacao.recibo.notas : [];
    const itens = [...daConta, ...this.#doRodape].map((nota) => criar("li", {}, ...textoDaNota(nota)));
    this.#lista.replaceChildren(...itens);
  }
}
