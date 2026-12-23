import type { Avaliacao } from "../avaliacao/avaliar.js";
import type { CampoValidado } from "../avaliacao/validacao.js";
import { AliquotasNaTela, type AcoesDasAliquotas } from "./aliquotas.js";
import { BarraDoTotal } from "./barra.js";
import { Busca, type AcoesDaBusca } from "./busca.js";
import { Complementares } from "./complementares.js";
import { Detalhes, type AcoesDosDetalhes } from "./detalhes.js";
import { criar, FOCO_DO_OUTRO_CASO, marcarErro, porFoco } from "./dom.js";
import { Formulario, type AcoesDoFormulario, type Calendario } from "./formulario.js";
import { Itens, type AcoesDosItens } from "./itens.js";
import { Resultado, type AcoesDoResultado } from "./resultado.js";
import { SeletivoNaTela, type AcoesDoSeletivo } from "./seletivo.js";
import { PainelDoTratamento, type AcoesDoTratamento } from "./tratamento.js";

export interface AcoesDaTela {
  busca: AcoesDaBusca;
  formulario: AcoesDoFormulario;
  tratamento: AcoesDoTratamento;
  detalhes: AcoesDosDetalhes;
  seletivo: AcoesDoSeletivo;
  aliquotas: AcoesDasAliquotas;
  itens: AcoesDosItens;
  resultado: AcoesDoResultado;
}

export class Tela {
  readonly elemento: HTMLDivElement;
  readonly busca: Busca;
  readonly formulario: Formulario;
  readonly barra: BarraDoTotal;
  readonly #tratamento: PainelDoTratamento;
  readonly #detalhes: Detalhes;
  readonly #seletivo: SeletivoNaTela;
  readonly #aliquotas: AliquotasNaTela;
  readonly #itens: Itens;
  readonly #resultado: Resultado;
  readonly #complementares: Complementares;

  constructor(raiz: ShadowRoot, calendario: Calendario, acoes: AcoesDaTela) {
    this.busca = new Busca(raiz, acoes.busca);
    this.formulario = new Formulario(calendario, acoes.formulario);
    this.#tratamento = new PainelDoTratamento(acoes.tratamento);
    this.#itens = new Itens(acoes.itens);
    this.#detalhes = new Detalhes(this.#itens.adicionar, acoes.detalhes);
    this.#seletivo = new SeletivoNaTela(acoes.seletivo);
    this.#aliquotas = new AliquotasNaTela(acoes.aliquotas);
    this.#resultado = new Resultado(acoes.resultado);
    this.#complementares = new Complementares(calendario.hoje);
    const saida = this.#saida();
    this.barra = new BarraDoTotal(raiz.host, saida);
    const conta = criar("div", { class: "conta" }, this.#venda(), saida);
    const partes = [conta, this.#complementares.elemento, this.barra.elemento];
    this.elemento = criar("div", { class: "documento", lang: "pt-BR" }, ...partes);
  }

  desenhar(avaliacao: Avaliacao): void {
    const { formulario, seletivo } = avaliacao;
    this.formulario.desenhar(formulario);
    this.busca.mostrarCodigo(avaliacao.nomenclatura);
    this.busca.mostrarProduto(formulario.produto, formulario.descricaoOficial);
    this.#detalhes.desenhar(formulario.completo, avaliacao.detalhes);
    this.#itens.desenhar(avaliacao.itens);
    this.#tratamento.desenhar(avaliacao.tratamento);
    this.#detalhes.desenharVariantes(seletivo?.variantes ?? null);
    this.#seletivo.desenhar(seletivo);
    this.#aliquotas.desenhar(avaliacao.aliquotas);
    if (avaliacao.abrirOpcionais) this.#detalhes.abrirOpcionais();
    this.#resultado.desenhar(avaliacao);
    this.#complementares.desenhar(avaliacao);
    this.barra.desenhar(avaliacao.tipo === "calculada" ? avaliacao.recibo.total : null);
  }

  desenharErros({ erros }: Avaliacao): void {
    for (const [campo, controle] of Object.entries(this.#controles())) {
      marcarErro(controle, erros.get(campo as CampoValidado) ?? "");
    }
  }

  focarCampo(campo: CampoValidado): void {
    const controle = this.#controles()[campo];
    controle.scrollIntoView({ block: "center" });
    controle.focus({ preventScroll: true });
  }

  avisar(texto: string): void {
    this.barra.avisar(texto);
    this.#resultado.avisar(texto);
  }

  tratamentoContem(elemento: Element | null): boolean {
    return this.#tratamento.elemento.contains(elemento);
  }

  focarTratamento(): void {
    (porFoco(this.elemento, FOCO_DO_OUTRO_CASO) ?? this.#tratamento.elemento).focus({ preventScroll: true });
  }

  focarProximoPasso(temValor: boolean): void {
    const resposta = this.#tratamento.primeiraResposta();
    if (resposta) return resposta.focus();
    if (!temValor) return this.formulario.focarValor();
    this.focarTratamento();
  }

  #controles(): Record<CampoValidado, HTMLInputElement> {
    return {
      ...this.#detalhes.controles,
      ...this.#aliquotas.controles,
      macos: this.#seletivo.macos,
      taxaSeletivo: this.#seletivo.taxa,
    };
  }

  #venda(): HTMLElement {
    const { campoValor, quando, semLocal, local, modo } = this.formulario;
    return criar(
      "div",
      { class: "venda", role: "group", "aria-label": "Dados da venda" },
      this.#itens.lista,
      this.busca.elemento,
      this.#tratamento.elemento,
      campoValor,
      this.#seletivo.elemento,
      quando,
      semLocal,
      local,
      this.#aliquotas.elemento,
      this.#detalhes.elemento,
      modo,
    );
  }

  #saida(): HTMLElement {
    const { recibo, botoes, anuncio } = this.#resultado;
    const atributos = { class: "saida", role: "group", "aria-label": "Resultado" };
    return criar("div", atributos, recibo, botoes, anuncio);
  }
}
