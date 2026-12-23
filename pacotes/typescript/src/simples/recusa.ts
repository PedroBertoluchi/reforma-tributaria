import type { ErroDeItem } from "../tipos.js";

export class RecusaSimples {
  constructor(readonly erros: ErroDeItem[]) {}

  corpo(instance: string) {
    return {
      type: "about:blank",
      title: "Erros no processamento do cálculo do Simples Nacional",
      status: 422,
      detail: `O cálculo contém ${this.erros.length} erro(s).`,
      instance,
      errors: this.erros,
    };
  }
}
