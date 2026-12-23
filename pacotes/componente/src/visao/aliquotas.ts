import { TRIBUTOS, type QuadroDeAliquotas } from "../avaliacao/aliquotas.js";
import type { Nominais } from "../motor.js";
import { botaoQuieto, campo, criar, entradaDecimal, escreverSeForaDeFoco } from "./dom.js";

export interface AcoesDasAliquotas {
  digitar: (tributo: keyof Nominais, aliquota: string) => void;
  voltarAOficial: () => void;
}

export class AliquotasNaTela {
  readonly elemento: HTMLElement;
  readonly controles: Record<keyof Nominais, HTMLInputElement> = {
    cbs: entradaDecimal(8, "Informe"),
    ibsEstadual: entradaDecimal(8, "Informe"),
    ibsMunicipal: entradaDecimal(8, "Informe"),
  };

  readonly #pedido = criar("p", { class: "celula" });
  readonly #voltar: HTMLDivElement;

  constructor(acoes: AcoesDasAliquotas) {
    const campos = TRIBUTOS.map(({ chave, rotulo }) => {
      const controle = this.controles[chave];
      controle.addEventListener("input", () => acoes.digitar(chave, controle.value));
      return campo(chave, rotulo, controle);
    });
    const voltar = botaoQuieto("Voltar à oficial", () => acoes.voltarAOficial());
    this.#voltar = criar("div", { class: "celula" }, voltar);
    const titulo = criar("h2", {}, "Alíquotas usadas (%)");
    this.elemento = criar(
      "section",
      { class: "bloco" },
      titulo,
      this.#pedido,
      criar("div", { class: "tres" }, ...campos),
      this.#voltar,
    );
  }

  desenhar(quadro: QuadroDeAliquotas | null): void {
    this.elemento.hidden = !quadro?.painel?.visivel;
    if (!quadro) return;
    for (const { chave, texto, oculto } of quadro.campos) {
      const controle = this.controles[chave];
      escreverSeForaDeFoco(controle, texto);
      controle.parentElement!.hidden = oculto;
    }
    if (!quadro.painel) return;
    this.#voltar.hidden = !quadro.painel.podeVoltar;
    this.#pedido.hidden = !quadro.painel.pedido;
    this.#pedido.textContent = quadro.painel.pedido;
  }
}
