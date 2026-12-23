import type { ItensDaVenda, LinhaDeItem } from "../avaliacao/guardados.js";
import type { Guardado } from "../estado.js";
import {
  botaoQuieto,
  campo,
  criar,
  entradaDecimal,
  escreverSeForaDeFoco,
  FOCO_DE_DESFAZER,
  focoDaTaxaDoItem,
  focoDoItem,
  marcarErro,
  marcarFoco,
} from "./dom.js";

export interface AcoesDosItens {
  remover: (posicao: number) => void;
  desfazer: () => void;
  adicionar: () => void;
  digitarTaxa: (guardado: Guardado, taxa: string) => void;
}

const ITEM_REMOVIDO = "Item removido. ";
const TITULO = "Itens desta venda";

export class Itens {
  readonly lista = criar("section", { class: "bloco itens-da-venda", "aria-label": TITULO, hidden: true });
  readonly adicionar: HTMLDivElement;
  readonly #acoes: AcoesDosItens;
  readonly #camposDeTaxa = new WeakMap<Guardado, HTMLDivElement>();
  readonly #cartoes = new WeakMap<Guardado, HTMLDetailsElement>();
  #camposCriados = 0;
  #desenhados: unknown[] = [];

  constructor(acoes: AcoesDosItens) {
    this.#acoes = acoes;
    const onclick = () => acoes.adicionar();
    const botao = marcarFoco("adicionar", criar("button", { type: "button", onclick }, "Adicionar item"));
    this.adicionar = criar("div", { class: "celula" }, botao);
  }

  desenhar({ linhas, removido }: ItensDaVenda): void {
    this.lista.hidden = !linhas.length && !removido;
    const desenhados = [
      removido,
      ...linhas.flatMap(({ guardado, nome, valor, tratamento, taxa }) => [
        guardado,
        nome,
        valor,
        tratamento,
        taxa !== null,
      ]),
    ];
    const iguais =
      desenhados.length === this.#desenhados.length &&
      desenhados.every((parte, posicao) => parte === this.#desenhados[posicao]);
    if (iguais) {
      linhas.forEach((linha, posicao) => linha.taxa && this.#campoDeTaxa(linha, posicao));
      return;
    }
    this.#desenhados = desenhados;
    this.lista.replaceChildren(
      criar("h2", {}, TITULO),
      ...linhas.map((linha, posicao) => this.#item(linha, posicao)),
      ...(removido ? [this.#desfazer()] : []),
    );
  }

  #desfazer(): HTMLParagraphElement {
    const botao = botaoQuieto("Desfazer", () => this.#acoes.desfazer(), FOCO_DE_DESFAZER);
    return criar("p", { class: "removido" }, ITEM_REMOVIDO, botao);
  }

  #item(linha: LinhaDeItem, posicao: number): HTMLDivElement {
    const cartao = this.#cartao(linha, posicao);
    return criar("div", {}, cartao, linha.taxa && this.#campoDeTaxa(linha, posicao));
  }

  #cartao({ guardado, nome, valor, tratamento }: LinhaDeItem, posicao: number): HTMLDetailsElement {
    const resumo = criar("summary", {}, criar("span", {}, nome), criar("span", {}, valor));
    const excluir = botaoQuieto("Excluir item", () => this.#acoes.remover(posicao));
    const cartao = criar(
      "details",
      { class: "item", open: this.#cartoes.get(guardado)?.open },
      marcarFoco(focoDoItem(posicao), resumo),
      criar("div", {}, criar("p", { class: "ajuda" }, tratamento), excluir),
    );
    this.#cartoes.set(guardado, cartao);
    return cartao;
  }

  #campoDeTaxa({ guardado, taxa }: LinhaDeItem, posicao: number): HTMLDivElement {
    let caixa = this.#camposDeTaxa.get(guardado);
    if (!caixa) {
      const novo = entradaDecimal(8, "Informe");
      novo.addEventListener("input", () => this.#acoes.digitarTaxa(guardado, novo.value));
      const rotulo = "Alíquota do Imposto Seletivo de " + guardado.nome + " (%)";
      caixa = campo("taxa-item-" + ++this.#camposCriados, rotulo, novo);
      this.#camposDeTaxa.set(guardado, caixa);
    }
    const controle = caixa.querySelector("input")!;
    marcarFoco(focoDaTaxaDoItem(posicao), controle);
    escreverSeForaDeFoco(controle, taxa!.digitada);
    marcarErro(controle, taxa!.erro);
    return caixa;
  }
}
