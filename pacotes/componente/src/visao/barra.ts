import { criar } from "./dom.js";

const TEMPO_DO_AVISO = 4000;

export class BarraDoTotal {
  readonly elemento: HTMLButtonElement;
  readonly #aviso = criar("span", { hidden: true });
  readonly #total = criar("span", { hidden: true });
  readonly #calculadora: Element;
  readonly #cupom: HTMLElement;
  #temporizador = 0;
  #ouvintes: AbortController | null = null;

  constructor(calculadora: Element, cupom: HTMLElement) {
    this.#calculadora = calculadora;
    this.#cupom = cupom;
    const atributos = {
      type: "button",
      class: "barra",
      popover: "manual",
      onmousedown: (evento: Event) => evento.preventDefault(),
      onclick: () => cupom.scrollIntoView({ block: "start" }),
    };
    this.elemento = criar("button", atributos, this.#aviso, this.#total);
  }

  ligar(): void {
    this.desligar();
    this.#ouvintes = new AbortController();
    const opcoes = { signal: this.#ouvintes.signal, passive: true, capture: true };
    const atualizar = () => this.#atualizar();
    for (const alvo of [window, window.visualViewport]) {
      alvo?.addEventListener("scroll", atualizar, opcoes);
      alvo?.addEventListener("resize", atualizar, opcoes);
    }
    this.#atualizar();
  }

  desligar(): void {
    this.#ouvintes?.abort();
  }

  desenhar(total: string | null): void {
    this.#total.hidden = !total;
    this.#total.textContent = total ? "Imposto: " + total : "";
    this.#atualizar();
  }

  avisar(texto: string): void {
    this.#aviso.textContent = texto;
    this.#aviso.hidden = false;
    clearTimeout(this.#temporizador);
    this.#temporizador = window.setTimeout(() => {
      this.#aviso.hidden = true;
      this.#atualizar();
    }, TEMPO_DO_AVISO);
    this.#atualizar();
  }

  #atualizar(): void {
    const barra = this.elemento;
    if (!barra.isConnected || !barra.showPopover) return;
    const janela = window.visualViewport;
    const topo = janela?.offsetTop ?? 0;
    const base = topo + (janela?.height ?? window.innerHeight);
    const mostrar = this.#temOQueMostrar(topo, base);
    barra.style.bottom = Math.max(0, window.innerHeight - base) + "px";
    if (mostrar === barra.matches(":popover-open")) return;
    if (mostrar) barra.showPopover();
    else barra.hidePopover();
  }

  #temOQueMostrar(topo: number, base: number): boolean {
    const calculadora = this.#calculadora.getBoundingClientRect();
    if (calculadora.bottom <= topo || calculadora.top >= base) return false;
    if (!this.#aviso.hidden) return true;
    const meio = (topo + base) / 2;
    if (calculadora.top > meio || calculadora.bottom <= meio) return false;
    const noCupom = this.#cupom.querySelector(".total")?.getBoundingClientRect();
    const aVista = noCupom !== undefined && noCupom.top >= topo && noCupom.bottom <= base;
    return !this.#total.hidden && !aVista;
  }
}
