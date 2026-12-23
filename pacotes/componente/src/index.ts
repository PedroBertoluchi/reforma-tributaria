import { ElementoCalculadora } from "./elemento.js";
import type { DetalheCalculo } from "./tipos-publicos.js";

export { ElementoCalculadora };
export type { DetalheCalculo, EstadoCalculadora, Resumo } from "./tipos-publicos.js";

if (!customElements.get("calculadora-reforma-tributaria")) {
  customElements.define("calculadora-reforma-tributaria", ElementoCalculadora);
}

declare global {
  interface HTMLElementTagNameMap {
    /** Calculadora de CBS, IBS e Imposto Seletivo. Emite `calculo` a cada resultado novo. */
    "calculadora-reforma-tributaria": ElementoCalculadora;
  }
  interface GlobalEventHandlersEventMap {
    /** Emitido pela calculadora a cada resultado novo. */
    calculo: CustomEvent<DetalheCalculo>;
  }
}
