import type { QuadroDoFormulario } from "../avaliacao/formulario.js";
import { UFS, type Periodo } from "../estado.js";
import { INICIO_DA_CBS, PRIMEIRA_DATA } from "../datas.js";
import { digitarValor, type ValorDigitado } from "../numeros.js";
import { aPartirDe } from "../textos.js";
import {
  botaoQuieto,
  campo,
  criar,
  entrada,
  escreverSeForaDeFoco,
  preencherSelect,
  selecionarAoEntrar,
} from "./dom.js";

export interface AcoesDoFormulario {
  valorAtual: () => ValorDigitado;
  digitarValor: (valor: ValorDigitado) => void;
  escolherPeriodo: (periodo: Periodo) => void;
  digitarData: (data: string) => void;
  informarLocal: () => void;
  escolherUf: (uf: string) => void;
  escolherMunicipio: (municipio: string) => void;
  alternarModo: () => void;
}

export interface Calendario {
  hoje: string;
  inicioDaCobranca: string;
}

function opcoesDePeriodo({ hoje, inicioDaCobranca }: Calendario): { periodo: Periodo; rotulo: string }[] {
  const cobranca = { periodo: "cobranca" as const, rotulo: aPartirDe(inicioDaCobranca) };
  return [
    ...(hoje < inicioDaCobranca ? [cobranca] : []),
    { periodo: "hoje", rotulo: hoje < INICIO_DA_CBS ? "Hoje (ano de teste)" : "Hoje" },
    { periodo: "outra", rotulo: "Outra data" },
  ];
}

export class Formulario {
  readonly campoValor: HTMLDivElement;
  readonly quando: HTMLFieldSetElement;
  readonly semLocal: HTMLDivElement;
  readonly local: HTMLDivElement;
  readonly modo: HTMLDivElement;
  readonly #valor = entrada({ inputmode: "decimal", maxlength: 24, placeholder: "0,00" });
  readonly #ajudaDoValor: HTMLElement;
  readonly #campoData: HTMLDivElement;
  readonly #botaoModo: HTMLButtonElement;
  readonly #radios = new Map<Periodo, HTMLInputElement>();
  readonly #data = criar("input", { type: "date", min: PRIMEIRA_DATA, max: "2099-12-31" });
  readonly #uf = criar("select");
  readonly #municipio = criar("select");
  readonly #acoes: AcoesDoFormulario;

  constructor(calendario: Calendario, acoes: AcoesDoFormulario) {
    this.#acoes = acoes;
    selecionarAoEntrar(this.#valor);
    this.#valor.addEventListener("input", (evento) => this.#digitarValor(evento as InputEvent));
    this.campoValor = campo("valor", "Valor da venda, antes de CBS e IBS (R$)", this.#valor, " ");
    this.#ajudaDoValor = this.campoValor.querySelector<HTMLElement>(".ajuda")!;
    this.#data.addEventListener("input", () => acoes.digitarData(this.#data.value));
    this.#campoData = campo("data-venda", "Data da venda", this.#data);
    this.quando = criar(
      "fieldset",
      { class: "celula" },
      criar("legend", {}, "Quando"),
      this.#montarPeriodos(calendario),
      this.#campoData,
    );
    this.semLocal = this.#montarSemLocal();
    this.local = this.#montarLocal();
    this.#botaoModo = botaoQuieto("", () => acoes.alternarModo());
    this.modo = criar("div", { class: "celula" }, this.#botaoModo);
  }

  escreverValor(texto: string): void {
    this.#valor.value = texto;
  }

  focarValor(): void {
    this.#valor.focus();
  }

  desenhar(quadro: QuadroDoFormulario): void {
    for (const [periodo, radio] of this.#radios) radio.checked = quadro.periodo === periodo;
    this.#campoData.hidden = quadro.periodo !== "outra";
    if (this.#data.value !== quadro.dataOutra) escreverSeForaDeFoco(this.#data, quadro.dataOutra);
    this.semLocal.hidden = quadro.mostraLocal;
    this.local.hidden = !quadro.mostraLocal;
    this.#uf.value = quadro.uf;
    preencherSelect(this.#municipio, quadro.municipios, quadro.municipio);
    this.#botaoModo.textContent = quadro.completo ? "Voltar ao modo simples" : "Modo completo (para contador)";
    this.#ajudaDoValor.textContent = quadro.ajudaDoValor;
  }

  #digitarValor(evento: InputEvent): void {
    const campoDoValor = this.#valor;
    const cursor = campoDoValor.selectionStart ?? campoDoValor.value.length;
    const depois = campoDoValor.value.length - cursor;
    const colado = /^insertFrom/.test(evento.inputType ?? "");
    const digitado = digitarValor(this.#acoes.valorAtual(), campoDoValor.value, cursor, colado);
    campoDoValor.value = digitado.texto;
    const posicao = Math.max(0, campoDoValor.value.length - depois);
    campoDoValor.setSelectionRange(posicao, posicao);
    this.#acoes.digitarValor(digitado);
  }

  #montarPeriodos(calendario: Calendario): HTMLDivElement {
    const marcas = opcoesDePeriodo(calendario).map(({ periodo, rotulo }) => {
      const onchange = () => this.#acoes.escolherPeriodo(periodo);
      const radio = criar("input", { type: "radio", name: "periodo", value: periodo, onchange });
      this.#radios.set(periodo, radio);
      return criar("label", {}, radio, rotulo);
    });
    return criar("div", { class: "marcas" }, ...marcas);
  }

  #montarSemLocal(): HTMLDivElement {
    const informar = botaoQuieto("Informar o local", () => {
      this.#acoes.informarLocal();
      this.#uf.focus();
    });
    return criar(
      "div",
      { class: "celula" },
      criar("div", { class: "topo" }, criar("span", { class: "rotulo" }, "Onde"), informar),
      criar("p", { class: "dado" }, "Não muda a conta até 2028"),
    );
  }

  #montarLocal(): HTMLDivElement {
    const ufs = UFS.map((uf) => ({ valor: uf, rotulo: uf }));
    preencherSelect(this.#uf, [{ valor: "", rotulo: "Escolha" }, ...ufs], "");
    this.#uf.addEventListener("change", () => this.#acoes.escolherUf(this.#uf.value));
    this.#municipio.addEventListener("change", () => this.#acoes.escolherMunicipio(this.#municipio.value));
    const estado = campo("uf", "Estado", this.#uf);
    return criar("div", { class: "duas" }, estado, campo("municipio", "Município", this.#municipio));
  }
}
