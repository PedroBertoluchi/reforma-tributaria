import { avaliar, cabeNoLink, type Avaliacao } from "./avaliacao/avaliar.js";
import { avisoDeItemAdicionado } from "./avaliacao/guardados.js";
import { semCalculo } from "./avaliacao/resumo.js";
import { cssDaCorDeDestaque } from "./cor.js";
import { dataCalculavel, hojeEmSaoPaulo } from "./datas.js";
import {
  alternarTroca,
  anoDaVenda,
  aplicarEstado,
  confirmarSubstancia,
  dataDaVenda,
  desfazerRemocao,
  digitarData,
  escolherOpcao,
  estadoDaVenda,
  fecharTroca,
  filtrarPorCst,
  fixarTratamento,
  guardarItem,
  informarLocal,
  mudarOpcional,
  novaVenda,
  refazerEscolha,
  removerItem,
  usarAliquota,
  usarCodigo,
  usarData,
  usarDataPadrao,
  usarExemplo,
  usarFiltro,
  usarMacos,
  usarModo,
  usarMunicipio,
  usarPeriodo,
  usarRemedio,
  usarSugestao,
  usarTaxa,
  usarUf,
  usarValor,
  usarValorDigitado,
  usarVariante,
  usarVendaComum,
  verDesdeACobranca,
  voltarAAliquotaOficial,
  type Venda,
} from "./estado.js";
import estilo from "./estilo.css";
import { COBRANCA, Motor } from "./motor.js";
import { lerValor } from "./numeros.js";
import type { DetalheCalculo, EstadoCalculadora } from "./tipos-publicos.js";
import { chaveDeFoco, FOCO_DE_DESFAZER, focoDoItem, porFoco } from "./visao/dom.js";
import { Tela, type AcoesDaTela } from "./visao/tela.js";

const ATRIBUTOS = ["tema", "modo", "codigo", "valor", "data", "cor-destaque", "exemplos", "foco-inicial"];
const PROPRIEDADES = ["tema", "modo", "codigo", "valor", "data", "corDestaque", "exemplos", "focoInicial"] as const;
const TELA_LARGA = "(min-width:1024px)";

let motorUnico: Motor | undefined;
const motorPadrao = (): Motor => (motorUnico ??= new Motor());
const pertenceAUf = (uf: string, municipio: string): boolean =>
  motorPadrao()
    .municipios(uf)
    .some(({ codigo }) => String(codigo) === municipio);

export class ElementoCalculadora extends HTMLElement {
  static get observedAttributes(): string[] {
    return ATRIBUTOS;
  }

  readonly #raiz: ShadowRoot;
  readonly #folhaDaCor = new CSSStyleSheet();
  readonly #venda = novaVenda();
  readonly #antesDeMontar: Partial<EstadoCalculadora>[] = [];
  #tela: Tela | null = null;
  #avaliacao: Avaliacao | null = null;
  #ultimoEvento = JSON.stringify(semCalculo());

  constructor() {
    super();
    this.#raiz = this.attachShadow({ mode: "open" });
    const folha = new CSSStyleSheet();
    folha.replaceSync(estilo);
    this.#raiz.adoptedStyleSheets = [folha, this.#folhaDaCor];
  }

  /** `auto`, `claro` ou `escuro`. */
  get tema(): string {
    return this.getAttribute("tema") ?? "auto";
  }
  set tema(tema: string) {
    this.setAttribute("tema", tema);
  }
  /** `simples` ou `completo`. */
  get modo(): string {
    return this.getAttribute("modo") === "completo" ? "completo" : "simples";
  }
  set modo(modo: string) {
    this.setAttribute("modo", modo);
  }
  /** NCM ou NBS do item. */
  get codigo(): string {
    return (this.#tela ? this.#venda.item?.codigo : this.getAttribute("codigo")) ?? "";
  }
  set codigo(codigo: string) {
    this.#definir("codigo", codigo);
  }
  /** Valor da venda com ponto decimal, como `1200.00`. */
  get valor(): string {
    return lerValor(this.#vendaDefinida().valor.texto) ?? "";
  }
  set valor(valor: string) {
    this.#definir("valor", valor);
  }
  /** Data da venda como AAAA-MM-DD. */
  get data(): string {
    return dataDaVenda(this.#vendaDefinida(), hojeEmSaoPaulo());
  }
  set data(data: string) {
    this.#definir("data", data);
  }
  /** Cor em hexadecimal, como `#0a7d5a`. Atributo `cor-destaque`. */
  get corDestaque(): string {
    return this.getAttribute("cor-destaque") ?? "";
  }
  set corDestaque(cor: string) {
    this.setAttribute("cor-destaque", cor);
  }
  /** Mostra os botões de exemplo. */
  get exemplos(): boolean {
    return this.hasAttribute("exemplos");
  }
  set exemplos(mostrar: boolean) {
    this.toggleAttribute("exemplos", Boolean(mostrar));
  }
  /** Foca a busca ao montar, em telas largas. Atributo `foco-inicial`. */
  get focoInicial(): boolean {
    return this.hasAttribute("foco-inicial");
  }
  set focoInicial(focar: boolean) {
    this.toggleAttribute("foco-inicial", Boolean(focar));
  }

  connectedCallback(): void {
    if (this.#tela) return this.#tela.barra.ligar();
    for (const propriedade of PROPRIEDADES) this.#reaplicar(propriedade);
    usarDataPadrao(this.#venda, hojeEmSaoPaulo());
    const calendario = { hoje: hojeEmSaoPaulo(), inicioDaCobranca: COBRANCA.inicio };
    this.#tela = new Tela(this.#raiz, calendario, this.#acoes());
    this.#tela.busca.permitirExemplos(this.exemplos);
    this.#raiz.append(this.#tela.elemento);
    for (const atributo of ATRIBUTOS) if (this.hasAttribute(atributo)) this.#aplicar(atributo);
    for (const estado of this.#antesDeMontar.splice(0)) this.#preencher(estado);
    this.#atualizar();
    this.#tela.barra.ligar();
    const visivel = this.getBoundingClientRect().width > 0;
    if (this.focoInicial && visivel && matchMedia(TELA_LARGA).matches) {
      this.#tela.busca.campo.focus({ preventScroll: true });
    }
  }

  disconnectedCallback(): void {
    this.#tela?.barra.desligar();
  }

  attributeChangedCallback(nome: string, antes: string | null, depois: string | null): void {
    if (!this.#tela || antes === depois) return;
    this.#aplicar(nome);
    this.#atualizar();
  }

  /** Venda em edição, para montar um link ou restaurar depois com `definirEstado`. */
  estado(): EstadoCalculadora {
    const resolvido = this.#avaliacao?.resolvido ?? { codigo: "", tratamento: "", quantidade: "" };
    return estadoDaVenda(this.#venda, resolvido, hojeEmSaoPaulo());
  }

  /** Falso quando a tela tem itens ou opcionais que `estado()` não carrega. */
  cabeNoLink(): boolean {
    const tratamento = this.#avaliacao?.resolvido.tratamento ?? "";
    return cabeNoLink(this.#venda, tratamento, motorPadrao(), this.data);
  }

  /** Cópia do detalhe do último evento `calculo`. */
  ultimoCalculo(): DetalheCalculo {
    return JSON.parse(this.#ultimoEvento) as DetalheCalculo;
  }

  /** Preenche a venda. Campos ausentes ou inválidos não passam para a tela. */
  definirEstado(estado: Partial<EstadoCalculadora>): void {
    if (!this.#tela) {
      this.#antesDeMontar.push({ ...estado });
      return;
    }
    this.#preencher(estado);
    this.#atualizar();
  }

  #preencher(estado: Partial<EstadoCalculadora>): void {
    const { trocouItem } = aplicarEstado(this.#venda, estado, hojeEmSaoPaulo(), pertenceAUf);
    if (trocouItem) this.#mostrarItem();
    if (typeof estado.valor === "string") this.#mostrarValor();
  }

  #vendaDefinida(): Venda {
    if (this.#tela) return this.#venda;
    const venda = novaVenda();
    usarValor(venda, this.getAttribute("valor") ?? "");
    usarDataPadrao(venda, hojeEmSaoPaulo());
    usarData(venda, this.getAttribute("data") ?? "", hojeEmSaoPaulo());
    return venda;
  }

  #definir(atributo: string, texto: string): void {
    if (!this.#tela || this.getAttribute(atributo) !== texto) return this.setAttribute(atributo, texto);
    this.#aplicar(atributo);
    this.#atualizar();
  }

  #reaplicar<Nome extends (typeof PROPRIEDADES)[number]>(nome: Nome): void {
    if (!Object.hasOwn(this, nome)) return;
    const valor: this[Nome] = this[nome];
    delete (this as Partial<this>)[nome];
    this[nome] = valor;
  }

  #aplicar(atributo: string): void {
    const valor = this.getAttribute(atributo) ?? "";
    if (atributo === "codigo") {
      usarCodigo(this.#venda, valor, "");
      this.#mostrarItem();
    } else if (atributo === "valor") {
      usarValor(this.#venda, valor);
      this.#mostrarValor();
    } else if (atributo === "data") {
      if (this.hasAttribute(atributo)) usarData(this.#venda, valor, hojeEmSaoPaulo());
      else usarDataPadrao(this.#venda, hojeEmSaoPaulo());
    } else if (atributo === "cor-destaque") {
      this.#folhaDaCor.replaceSync(cssDaCorDeDestaque(valor));
    } else if (atributo === "exemplos") {
      this.#tela!.busca.permitirExemplos(this.exemplos);
    }
  }

  #mostrarItem(): void {
    this.#tela!.busca.escrever(this.#venda.item?.nome ?? "");
  }

  #mostrarValor(): void {
    this.#tela!.formulario.escreverValor(this.#venda.valor.texto);
  }

  #atualizar(): void {
    if (!this.#tela) return;
    const ativo = this.#raiz.activeElement;
    const foco = chaveDeFoco(ativo);
    const noTratamento = this.#tela.tratamentoContem(ativo);
    usarModo(this.#venda, this.modo === "completo");
    this.#avaliacao = avaliar(this.#venda, motorPadrao(), hojeEmSaoPaulo());
    this.#relatarDefeito(this.#avaliacao);
    this.#tela.desenhar(this.#avaliacao);
    this.#emitir(this.#avaliacao.detalhe);
    this.#tela.desenharErros(this.#avaliacao);
    if (foco && !this.#focar(foco) && noTratamento) this.#tela.focarTratamento();
  }

  #relatarDefeito(avaliacao: Avaliacao): void {
    if (avaliacao.tipo === "recusada" && avaliacao.defeito !== null) reportError(avaliacao.defeito);
  }

  #focar(chave: string): boolean {
    const alvo = porFoco(this.#raiz, chave);
    alvo?.focus({ preventScroll: true });
    return alvo !== null;
  }

  #emitir(detail: DetalheCalculo): void {
    const chave = JSON.stringify(detail);
    if (chave === this.#ultimoEvento) return;
    this.#ultimoEvento = chave;
    this.dispatchEvent(new CustomEvent("calculo", { bubbles: true, composed: true, detail }));
  }

  #mudar(alterar: (venda: Venda) => void): void {
    alterar(this.#venda);
    this.#atualizar();
  }

  #mudarEFocarValor(alterar: (venda: Venda) => void): void {
    this.#mudar(alterar);
    this.#tela!.formulario.focarValor();
  }

  #ano(): number {
    return anoDaVenda(this.#venda, hojeEmSaoPaulo());
  }

  #acoes(): AcoesDaTela {
    return {
      busca: this.#acoesDaBusca(),
      formulario: this.#acoesDoFormulario(),
      tratamento: this.#acoesDoTratamento(),
      detalhes: {
        mudarOpcional: (opcional, valor) => this.#mudar((venda) => mudarOpcional(venda, opcional, valor)),
        filtrar: (texto) => this.#mudar((venda) => usarFiltro(venda, texto)),
        escolherCst: (cst) => this.#mudar((venda) => filtrarPorCst(venda, cst)),
        escolherClasse: (cClassTrib) => this.#mudar((venda) => fixarTratamento(venda, cClassTrib)),
        escolherVariante: (variante) => this.#mudar((venda) => usarVariante(venda, variante)),
      },
      seletivo: {
        digitarTaxa: (taxa) => this.#mudar((venda) => usarTaxa(venda.taxaSeletivo, this.#ano(), taxa)),
        voltarATaxaDaLei: () => this.#mudarEFocarValor((venda) => usarTaxa(venda.taxaSeletivo, this.#ano(), "")),
        temTaxaDigitada: () => Boolean(this.#venda.taxaSeletivo[this.#ano()]),
        digitarMacos: (macos) => this.#mudar((venda) => usarMacos(venda, macos)),
      },
      aliquotas: {
        digitar: (tributo, aliquota) => this.#mudar((venda) => usarAliquota(venda, this.#ano(), tributo, aliquota)),
        voltarAOficial: () => this.#mudarEFocarValor((venda) => voltarAAliquotaOficial(venda, this.#ano())),
      },
      itens: {
        remover: (posicao) => this.#remover(posicao),
        desfazer: () => this.#desfazer(),
        adicionar: () => this.#adicionar(),
        digitarTaxa: (guardado, taxa) => this.#mudar(() => usarTaxa(guardado.ajustes.taxas, this.#ano(), taxa)),
      },
      resultado: {
        verDesdeACobranca: () => this.#mudarEFocarValor((venda) => verDesdeACobranca(venda, hojeEmSaoPaulo())),
        preencher: (campo) => this.#tela!.focarCampo(campo),
      },
    };
  }

  #responder(alterar: (venda: Venda) => void): void {
    alterar(this.#venda);
    this.#mostrarItem();
    this.#atualizar();
    this.#tela!.focarProximoPasso(Boolean(this.#venda.valor.texto));
  }

  #acoesDaBusca(): AcoesDaTela["busca"] {
    return {
      selecionar: (sugestao, codigoDigitado) =>
        this.#responder((venda) => usarSugestao(venda, sugestao, codigoDigitado)),
      usarVendaComum: () => this.#responder(usarVendaComum),
      usarRemedio: () => this.#responder(usarRemedio),
      usarExemplo: (exemplo) =>
        this.#responder((venda) => {
          usarExemplo(venda, exemplo);
          this.#mostrarValor();
        }),
      dataDoCatalogo: () => (dataCalculavel(this.data) ? this.data : hojeEmSaoPaulo()),
    };
  }

  #acoesDoFormulario(): AcoesDaTela["formulario"] {
    return {
      valorAtual: () => this.#venda.valor,
      digitarValor: (valor) => this.#mudar((venda) => usarValorDigitado(venda, valor)),
      escolherPeriodo: (periodo) => this.#mudar((venda) => usarPeriodo(venda, periodo, hojeEmSaoPaulo())),
      digitarData: (data) => this.#mudar((venda) => digitarData(venda, data)),
      informarLocal: () => this.#mudar(informarLocal),
      escolherUf: (uf) => this.#mudar((venda) => usarUf(venda, uf)),
      escolherMunicipio: (municipio) => this.#mudar((venda) => usarMunicipio(venda, municipio)),
      alternarModo: () => {
        this.modo = this.modo === "completo" ? "simples" : "completo";
      },
    };
  }

  #acoesDoTratamento(): AcoesDaTela["tratamento"] {
    return {
      escolherOpcao: (posicao) => this.#responder((venda) => escolherOpcao(venda, posicao)),
      escolher: (cClassTrib) => this.#responder((venda) => fixarTratamento(venda, cClassTrib)),
      trocarPorRemedio: () => this.#responder(usarRemedio),
      confirmarSubstancia: () => this.#responder(confirmarSubstancia),
      alternarTroca: () => this.#mudar(alternarTroca),
      refazer: () => this.#responder(refazerEscolha),
      usarCasoEspecial: () => {
        fecharTroca(this.#venda);
        this.modo = "completo";
        this.#atualizar();
      },
    };
  }

  #remover(posicao: number): void {
    removerItem(this.#venda, posicao);
    this.#atualizar();
    if (!this.#raiz.activeElement) this.#focar(FOCO_DE_DESFAZER);
  }

  #desfazer(): void {
    const posicao = desfazerRemocao(this.#venda);
    this.#atualizar();
    if (!this.#raiz.activeElement && posicao !== null) this.#focar(focoDoItem(posicao));
  }

  #adicionar(): void {
    const atual = this.#avaliacao?.itemAtual;
    if (!atual) return this.#tela!.formulario.focarValor();
    guardarItem(this.#venda, atual);
    this.#mostrarItem();
    this.#mostrarValor();
    this.#atualizar();
    this.#tela!.busca.campo.focus();
    this.#tela!.avisar(avisoDeItemAdicionado(atual.nome, this.#venda.guardados.length));
  }
}
