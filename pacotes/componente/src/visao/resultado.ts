import type { Avaliacao, Pendencia } from "../avaliacao/avaliar.js";
import type { Traducao } from "../avaliacao/erros.js";
import type { Recibo } from "../avaliacao/recibo.js";
import type { CampoValidado } from "../avaliacao/validacao.js";
import { TITULO_DO_RECIBO } from "../textos.js";
import { arquivosDoRecibo, botoesDoRecibo } from "./acoes.js";
import { criar, marcarFoco, textoDaNota } from "./dom.js";
import { reciboEmBranco, reciboNaTela } from "./recibo.js";

export interface AcoesDoResultado {
  verDesdeACobranca: () => void;
  preencher: (campo: CampoValidado) => void;
}

const REPOSITORIO = "https://github.com/PedroBertoluchi/reforma-tributaria";
const TEMPO_DO_ANUNCIO = 600;

export class Resultado {
  readonly recibo = criar("div");
  readonly botoes = criar("div", { class: "acoes" });
  readonly anuncio = criar("div", { class: "so-leitor", role: "status" });
  readonly #acoesDaPagina = criar("slot", { name: "acoes" });
  readonly #acoes: AcoesDoResultado;
  #memoriaAberta = false;
  #arquivosAbertos = false;
  #temporizador = 0;
  #anunciado = "";

  constructor(acoes: AcoesDoResultado) {
    this.#acoes = acoes;
  }

  desenhar(avaliacao: Avaliacao): void {
    const recibo = avaliacao.tipo === "calculada" ? avaliacao.recibo : null;
    this.recibo.replaceChildren(this.#conteudo(avaliacao));
    this.botoes.replaceChildren(...(recibo ? this.#botoes(recibo) : []));
    this.#anunciar(recibo?.anuncio ?? "");
  }

  avisar(texto: string): void {
    this.#anunciar([texto, this.#anunciado].filter(Boolean).join(". "));
  }

  #botoes(recibo: Recibo): HTMLElement[] {
    const alternar = (aberto: boolean) => (this.#arquivosAbertos = aberto);
    const arquivos = arquivosDoRecibo(recibo, { aberto: this.#arquivosAbertos, alternar });
    return [...botoesDoRecibo(recibo), this.#acoesDaPagina, ...(arquivos ? [arquivos] : [])];
  }

  #anunciar(texto: string): void {
    this.#anunciado = texto;
    clearTimeout(this.#temporizador);
    if (!texto) this.anuncio.textContent = "";
    else this.#temporizador = window.setTimeout(() => (this.anuncio.textContent = texto), TEMPO_DO_ANUNCIO);
  }

  #conteudo(avaliacao: Avaliacao): HTMLDivElement {
    switch (avaliacao.tipo) {
      case "calculada":
        return this.#calculo(avaliacao.recibo);
      case "vazia":
        return reciboEmBranco(avaliacao.partes, avaliacao.mensagem);
      case "pendente":
        return this.#pendencia(avaliacao);
      case "perguntando":
        return this.#aguardandoResposta();
      case "recusada":
        return this.#falha(avaliacao.erro);
    }
  }

  #calculo(recibo: Recibo): HTMLDivElement {
    const alternar = (aberta: boolean) => (this.#memoriaAberta = aberta);
    return reciboNaTela(recibo, { aberta: this.#memoriaAberta, alternar });
  }

  #pendencia({ mensagem, cobranca, preencher }: Pendencia): HTMLDivElement {
    const caixa = criar("div", { class: "recibo" }, criar("h2", {}, TITULO_DO_RECIBO), criar("p", {}, mensagem));
    if (cobranca) {
      const onclick = () => this.#acoes.verDesdeACobranca();
      const botao = marcarFoco("cobranca", criar("button", { type: "button", onclick }, cobranca.botao));
      caixa.append(criar("p", {}, ...textoDaNota(cobranca.nota)), criar("div", {}, botao));
    }
    if (preencher) {
      const onclick = () => this.#acoes.preencher(preencher);
      const botao = criar("button", { type: "button", onclick }, "Preencher os percentuais");
      caixa.append(criar("div", {}, marcarFoco("preencher", botao)));
    }
    return caixa;
  }

  #aguardandoResposta(): HTMLDivElement {
    const onde = [criar("span", { class: "ao-lado" }, "ao lado"), criar("span", { class: "acima" }, "acima")];
    const frase = criar("p", {}, "Responda a pergunta ", ...onde, " para ver o imposto.");
    return criar("div", { class: "recibo" }, criar("h2", {}, TITULO_DO_RECIBO), frase);
  }

  #falha({ texto, tecnico, codigo }: Traducao): HTMLDivElement {
    const avisar = criar("a", { href: REPOSITORIO + "/issues", target: "_blank", rel: "noopener" }, "Avisar no GitHub");
    return criar(
      "div",
      { class: "recibo", role: "alert" },
      criar("h2", {}, "Não calculado"),
      criar("p", {}, texto),
      tecnico ? criar("p", {}, avisar) : null,
      criar("p", { class: "ajuda" }, "Detalhe: " + codigo),
    );
  }
}
