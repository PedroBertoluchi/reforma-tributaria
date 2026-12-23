import type { QuadroDetalhes } from "../avaliacao/detalhes.js";
import type { CampoDoSeletivo } from "../avaliacao/seletivo.js";
import type { CAMPOS_OPCIONAIS } from "../avaliacao/validacao.js";
import type { Opcional } from "../estado.js";
import { campo, criar, entrada, entradaDecimal, escreverSeForaDeFoco, preencherSelect, type Filho } from "./dom.js";

export interface AcoesDosDetalhes {
  mudarOpcional: (opcional: Opcional, valor: string) => void;
  filtrar: (texto: string) => void;
  escolherCst: (cst: string) => void;
  escolherClasse: (cClassTrib: string) => void;
  escolherVariante: (variante: string) => void;
}

type CampoOpcional = (typeof CAMPOS_OPCIONAIS)[number];

const ENTES = ["Não", "União", "Estado", "Distrito Federal", "Município", "Consórcio público", "Comitê Gestor do IBS"];
const UNIDADES = ["UN", "VN", "M3", "KG", "LT"];

const bloco = (titulo: string, ...filhos: Filho[]): HTMLElement =>
  criar("section", { class: "bloco" }, criar("h2", {}, titulo), ...filhos);

const lado = (...campos: HTMLElement[]): HTMLDivElement => criar("div", { class: "duas" }, ...campos);

export class Detalhes {
  readonly elemento: HTMLDivElement;
  readonly controles: Record<CampoOpcional, HTMLInputElement> = {
    quantidade: entradaDecimal(20),
    seletivoQuantidade: entradaDecimal(20),
    seletivoBase: entradaDecimal(20),
    seletivoInformado: entradaDecimal(20),
    seletivoAdRem: entradaDecimal(20),
  };

  readonly #hora = criar("input", { type: "time" });
  readonly #compra = criar("select");
  readonly #unidade = criar("select");
  readonly #regular = criar("select");
  readonly #classeDoSeletivo = criar("select");
  readonly #filtro = entrada({ type: "search", placeholder: "Código ou palavra" });
  readonly #cst = criar("select");
  readonly #classe = criar("select");
  readonly #variante = criar("select");
  readonly #campoDaVariante = campo("variante", "Caso do Imposto Seletivo", this.#variante);
  readonly #codigoDoItem = criar("p", { class: "celula" });
  readonly #descricaoDaClasse = criar("p", { class: "celula" });
  readonly #opcionais: HTMLDetailsElement;
  readonly #acoes: AcoesDosDetalhes;

  constructor(adicionar: HTMLElement, acoes: AcoesDosDetalhes) {
    this.#acoes = acoes;
    const unidades = UNIDADES.map((unidade) => ({ valor: unidade, rotulo: unidade }));
    preencherSelect(this.#unidade, [{ valor: "", rotulo: "UN" }, ...unidades], "");
    const entes = ENTES.map((rotulo, codigo) => ({ valor: codigo ? String(codigo) : "", rotulo }));
    preencherSelect(this.#compra, entes, "");
    this.#ouvirOpcionais();
    this.#ouvirEscolhas();
    this.#opcionais = this.#montarOpcionais();
    this.elemento = criar("div", {}, this.#montarOperacao(), this.#montarItem(), adicionar);
  }

  desenhar(completo: boolean, quadro: QuadroDetalhes | null): void {
    this.elemento.hidden = !completo;
    if (!quadro) return;
    preencherSelect(this.#cst, quadro.csts, quadro.cst);
    preencherSelect(this.#classe, quadro.classes, quadro.classe);
    this.#descricaoDaClasse.textContent = quadro.descricaoDaClasse;
    this.#codigoDoItem.textContent = quadro.codigoDoItem;
    preencherSelect(this.#regular, quadro.regulares, quadro.regular);
    preencherSelect(this.#classeDoSeletivo, quadro.classesDoSeletivo, quadro.classeDoSeletivo);
    const { unidade, ...digitados } = quadro.digitados;
    escreverSeForaDeFoco(this.#unidade, unidade);
    for (const [nome, controle] of Object.entries(this.controles)) {
      escreverSeForaDeFoco(controle, digitados[nome as CampoOpcional]);
    }
    if (quadro.monofasico) this.abrirOpcionais();
  }

  desenharVariantes(variantes: CampoDoSeletivo["variantes"]): void {
    this.#campoDaVariante.hidden = !variantes;
    if (variantes) preencherSelect(this.#variante, variantes.opcoes, variantes.escolhida);
  }

  abrirOpcionais(): void {
    this.#opcionais.open = true;
  }

  #ouvirOpcionais(): void {
    const opcionais: [Opcional, HTMLInputElement | HTMLSelectElement][] = [
      ["hora", this.#hora],
      ["compra", this.#compra],
      ["unidade", this.#unidade],
      ["regular", this.#regular],
      ["seletivoClasse", this.#classeDoSeletivo],
      ...(Object.entries(this.controles) as [CampoOpcional, HTMLInputElement][]),
    ];
    for (const [opcional, controle] of opcionais) {
      const evento = controle instanceof HTMLSelectElement ? "change" : "input";
      controle.addEventListener(evento, () => this.#acoes.mudarOpcional(opcional, controle.value));
    }
  }

  #ouvirEscolhas(): void {
    this.#filtro.addEventListener("input", () => this.#acoes.filtrar(this.#filtro.value));
    this.#cst.addEventListener("change", () => this.#acoes.escolherCst(this.#cst.value));
    this.#classe.addEventListener("change", () => this.#acoes.escolherClasse(this.#classe.value));
    this.#variante.addEventListener("change", () => this.#acoes.escolherVariante(this.#variante.value));
  }

  #montarOperacao(): HTMLElement {
    const hora = campo("hora", "Hora da venda", this.#hora);
    return bloco("Operação", lado(hora, campo("compra", "Compra governamental", this.#compra)));
  }

  #montarItem(): HTMLElement {
    const cst = campo("cst", "CST", this.#cst);
    return bloco(
      "Item",
      this.#codigoDoItem,
      this.#campoDaVariante,
      campo("filtro", "Filtrar classificações", this.#filtro),
      lado(cst, campo("classe", "Classificação (cClassTrib)", this.#classe)),
      this.#descricaoDaClasse,
      this.#opcionais,
    );
  }

  #montarOpcionais(): HTMLDetailsElement {
    const { quantidade, seletivoBase, seletivoQuantidade, seletivoInformado, seletivoAdRem } = this.controles;
    const regular = campo("regular", "Tributação regular (quando há suspensão)", this.#regular);
    const conteudo = criar(
      "div",
      {},
      lado(campo("quantidade", "Quantidade", quantidade), campo("unidade", "Unidade", this.#unidade)),
      regular,
      campo("seletivoClasse", "Classificação do Imposto Seletivo", this.#classeDoSeletivo),
      lado(
        campo("seletivoBase", "Base do Seletivo (R$)", seletivoBase),
        campo("seletivoQuantidade", "Quantidade no Seletivo", seletivoQuantidade),
        campo("seletivoInformado", "Seletivo informado (R$)", seletivoInformado),
        campo("seletivoAdRem", "Seletivo por unidade (R$)", seletivoAdRem),
      ),
    );
    return criar("details", {}, criar("summary", {}, "Mostrar opcionais"), conteudo);
  }
}
