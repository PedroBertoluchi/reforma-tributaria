import type { CampoDoSeletivo } from "../avaliacao/seletivo.js";
import { botaoQuieto, campo, criar, entradaDecimal, escreverSeForaDeFoco, textoDaNota } from "./dom.js";

export interface AcoesDoSeletivo {
  digitarTaxa: (taxa: string) => void;
  voltarATaxaDaLei: () => void;
  temTaxaDigitada: () => boolean;
  digitarMacos: (macos: string) => void;
}

export class SeletivoNaTela {
  readonly elemento: HTMLDivElement;
  readonly taxa = entradaDecimal(8, "Informe");
  readonly macos = entradaDecimal(20);
  readonly #ajuda: HTMLElement;
  readonly #voltar: HTMLButtonElement;
  readonly #campoDaTaxa: HTMLDivElement;
  readonly #campoDosMacos: HTMLDivElement;
  #taxaPadrao = "";

  constructor(acoes: AcoesDoSeletivo) {
    this.taxa.addEventListener("input", () => acoes.digitarTaxa(this.taxa.value));
    this.taxa.addEventListener("blur", () => {
      if (!acoes.temTaxaDigitada()) this.taxa.value = this.#taxaPadrao;
    });
    const campoDaTaxa = campo("taxa-seletivo", "Alíquota do Imposto Seletivo (%)", this.taxa, " ");
    this.#ajuda = campoDaTaxa.querySelector<HTMLElement>(".ajuda")!;
    this.#voltar = botaoQuieto("Voltar à alíquota da lei", () => acoes.voltarATaxaDaLei());
    campoDaTaxa.append(this.#voltar);
    this.macos.addEventListener("input", () => acoes.digitarMacos(this.macos.value));
    this.#campoDosMacos = campo("macos", "Maços de 20 cigarros nesta venda", this.macos);
    this.#campoDaTaxa = campoDaTaxa;
    this.elemento = criar("div", {}, campoDaTaxa, this.#campoDosMacos);
  }

  desenhar(seletivo: CampoDoSeletivo | null): void {
    this.elemento.hidden = !seletivo || (!seletivo.mostraTaxa && !seletivo.macos.visivel);
    if (!seletivo) return;
    const { ajuda, macos, mostraTaxa } = seletivo;
    this.#campoDaTaxa.hidden = !mostraTaxa;
    this.#taxaPadrao = seletivo.taxaPadrao;
    escreverSeForaDeFoco(this.taxa, seletivo.taxa);
    this.#voltar.hidden = !seletivo.podeVoltar;
    this.#ajuda.replaceChildren(...textoDaNota(ajuda));
    this.#campoDosMacos.hidden = !macos.visivel;
    escreverSeForaDeFoco(this.macos, macos.valor);
  }
}
