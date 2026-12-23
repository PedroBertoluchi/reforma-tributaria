import type { Paineis } from "../avaliacao/avaliar.js";
import type { Alternativa, AlternativaDeTratamento, Faixa, Regra } from "../avaliacao/perguntas.js";
import { criar, focoDaTroca, focoDoModoDeVenda, focoDoTratamento, FOCO_DO_OUTRO_CASO, marcarFoco } from "./dom.js";

export interface AcoesDoTratamento {
  escolherOpcao: (posicao: number) => void;
  escolher: (cClassTrib: string) => void;
  trocarPorRemedio: () => void;
  confirmarSubstancia: () => void;
  alternarTroca: () => void;
  refazer: () => void;
  usarCasoEspecial: () => void;
}

type FaixaAplicada = Extract<Faixa, { tipo: "aplicado" }>;

const semApoio = (principal: string): Alternativa => ({ principal, apoio: "" });

function botao(chave: string, alternativa: Alternativa, acao: () => void, marcada = false): HTMLButtonElement {
  const { principal, apoio } = alternativa;
  const elemento = criar(
    "button",
    { type: "button", onclick: acao, "aria-pressed": marcada ? "true" : undefined },
    criar("span", {}, principal),
    apoio ? criar("span", { class: "ajuda" }, apoio) : null,
  );
  return marcarFoco(chave, elemento);
}

const pergunta = (titulo: string, botoes: HTMLButtonElement[]): HTMLElement[] => [
  criar("p", { class: "dado" }, titulo),
  criar("div", { class: "alternativas", role: "group", "aria-label": titulo }, ...botoes),
];

function regrasDaLei(regras: Regra[]): HTMLElement[] {
  if (!regras.length) return [];
  const links = regras.flatMap(({ artigo, link }, posicao) => [
    posicao ? "; " : "",
    criar("a", { href: link, target: "_blank", rel: "noopener noreferrer" }, artigo),
  ]);
  return [criar("p", { class: "ajuda" }, "Veja quem tem direito: ", ...links)];
}

export class PainelDoTratamento {
  readonly elemento = criar("div", { class: "celula", tabindex: "-1" });
  readonly #acoes: AcoesDoTratamento;

  constructor(acoes: AcoesDoTratamento) {
    this.#acoes = acoes;
  }

  desenhar(tratamento: Paineis["tratamento"]): void {
    this.elemento.hidden = !tratamento;
    const faixa = tratamento?.faixa;
    this.elemento.classList.toggle("pendente", Boolean(faixa) && faixa?.tipo !== "aplicado");
    this.elemento.replaceChildren(...(faixa ? this.#faixa(faixa) : []));
    if (tratamento?.alerta) this.elemento.append(criar("p", { class: "alerta" }, tratamento.alerta));
  }

  primeiraResposta(): HTMLButtonElement | null {
    if (!this.elemento.classList.contains("pendente")) return null;
    return this.elemento.querySelector<HTMLButtonElement>(".alternativas button");
  }

  #botaoDoOutroCaso(trocando: boolean): HTMLButtonElement {
    const onclick = () => this.#acoes.alternarTroca();
    const atributos = { type: "button", class: "quieto outro-caso", "aria-expanded": String(trocando), onclick };
    const rotulo = trocando ? "Fechar" : "Meu caso é outro";
    return marcarFoco(FOCO_DO_OUTRO_CASO, criar("button", atributos, rotulo));
  }

  #faixa(faixa: Faixa): HTMLElement[] {
    if (faixa.tipo === "comoEVendido") {
      const botoes = faixa.opcoes.map((opcao) =>
        botao(focoDoModoDeVenda(opcao.posicao), opcao, () => this.#acoes.escolherOpcao(opcao.posicao)),
      );
      return [...pergunta(faixa.titulo, botoes), ...regrasDaLei(faixa.regras)];
    }
    if (faixa.tipo === "qualTratamento") {
      const botoes = faixa.opcoes.map((opcao) => this.#botaoDeTratamento(focoDoTratamento(opcao.cClassTrib), opcao));
      return [...pergunta(faixa.titulo, botoes), ...regrasDaLei(faixa.regras)];
    }
    if (faixa.tipo === "substancia") {
      return pergunta(faixa.titulo, [
        botao("remedio", faixa.remedio, () => this.#acoes.trocarPorRemedio()),
        botao("pura", faixa.pura, () => this.#acoes.confirmarSubstancia()),
      ]);
    }
    const aplicado = this.#aplicado(faixa);
    return faixa.trocando ? [...aplicado, this.#listaDeTrocas(faixa)] : aplicado;
  }

  #botaoDeTratamento(chave: string, alternativa: AlternativaDeTratamento): HTMLButtonElement {
    const { cClassTrib, marcada } = alternativa;
    return botao(chave, alternativa, () => this.#acoes.escolher(cClassTrib), marcada);
  }

  #aplicado({ completo, descricao, trocando }: FaixaAplicada): HTMLElement[] {
    const texto = criar("p", { class: completo ? "dado" : "aplicado" }, descricao);
    const linha = criar("div", { class: "topo" }, texto, this.#botaoDoOutroCaso(trocando));
    return completo ? [criar("span", { class: "rotulo" }, "Tratamento"), linha] : [linha];
  }

  #listaDeTrocas({ trocas, podeRefazer }: FaixaAplicada): HTMLDivElement {
    const refazer = semApoio("Escolher de novo como é vendido");
    const especial = semApoio("Caso especial (exportação, governo, outros)");
    return criar(
      "div",
      { class: "alternativas" },
      ...trocas.map((troca) => this.#botaoDeTratamento(focoDaTroca(troca.cClassTrib), troca)),
      podeRefazer ? botao("refazer", refazer, () => this.#acoes.refazer()) : null,
      botao("especial", especial, () => this.#acoes.usarCasoEspecial()),
    );
  }
}
