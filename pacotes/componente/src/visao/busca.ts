import { EXEMPLOS, type Exemplo } from "../estado.js";
import { POPULARES } from "../motor.js";
import { formatarCodigo } from "../numeros.js";
import { daTabelaOficial, doCatalogo, ehCodigo, juntar, populares, type Sugestao } from "../sugestoes.js";
import { botaoQuieto, campo, criar, entrada, idDaSugestao, selecionarAoEntrar } from "./dom.js";

export interface AcoesDaBusca {
  selecionar: (sugestao: Sugestao, codigoDigitado: boolean) => void;
  usarVendaComum: () => void;
  usarRemedio: () => void;
  usarExemplo: (exemplo: Exemplo) => void;
  dataDoCatalogo: () => string;
}

type Fase = "foraDaLista" | "carregando" | "lento" | "pronto" | "falhou";

const MAXIMO_DE_SUGESTOES = 7;
const ESPERA_DA_DIGITACAO = 90;
const ESPERA_PARA_AVISAR = 4000;
const TABELA_NAO_BAIXOU = "Não deu para baixar a tabela de produtos. Se continuar assim, recarregue a página.";
const PODE_TER_REDUCAO = "Alimento, remédio e higiene podem ter redução; a venda comum calcula sem nenhuma.";
const FORA_DA_LISTA =
  "Esse nome não está na nossa lista. Tente uma palavra mais simples ou procure na tabela oficial, que usa nomes " +
  "técnicos. " +
  PODE_TER_REDUCAO;
const NADA_ACHADO =
  "A tabela oficial também não tem esse nome. Tente o material ou o tipo do produto, ou o código NCM da sua nota. " +
  PODE_TER_REDUCAO;
const SO_NA_TABELA_OFICIAL = "Da tabela oficial: escolha só se a descrição for a do seu produto.";

let catalogo: Promise<typeof import("../busca-catalogo.js")> | undefined;

const carregarCatalogo = () =>
  (catalogo ??= import("../busca-catalogo.js").catch((falha: unknown) => {
    catalogo = undefined;
    throw falha;
  }));

const ponteiroGrosso = (): boolean => matchMedia("(pointer:coarse)").matches;

export class Busca {
  readonly campo = entrada({
    role: "combobox",
    "aria-expanded": "false",
    "aria-controls": "lista",
    "aria-autocomplete": "list",
    placeholder: "Nome do produto ou código",
    enterkeyhint: "search",
    maxlength: 200,
  });

  readonly elemento: HTMLDivElement;
  readonly #exemplos: HTMLParagraphElement;
  readonly #codigo = criar("span", { class: "codigo" });
  readonly #descricao = criar("p", { class: "ajuda", hidden: true });
  readonly #lista = criar("div", { class: "lista", hidden: true });
  readonly #fala = criar("div", { class: "so-leitor", role: "status" });
  readonly #raiz: ShadowRoot;
  readonly #acoes: AcoesDaBusca;
  #sugestoes: Sugestao[] = [];
  #ativa = -1;
  #vez = 0;
  #foraDaLista = false;
  #produto = "";
  #comExemplos = false;

  constructor(raiz: ShadowRoot, acoes: AcoesDaBusca) {
    this.#raiz = raiz;
    this.#acoes = acoes;
    this.#ouvirCampo();
    this.#lista.addEventListener("mousedown", (evento) => evento.preventDefault());
    this.#lista.addEventListener("focusout", (evento) => this.#desistirSeOFocoSaiu(evento));
    this.#lista.addEventListener("keydown", (evento) => this.#teclarNaLista(evento));
    this.#exemplos = criar(
      "p",
      { class: "exemplos" },
      "Exemplos:",
      ...EXEMPLOS.map((exemplo) => botaoQuieto(exemplo.nome, () => acoes.usarExemplo(exemplo))),
    );
    this.elemento = criar(
      "div",
      { class: "celula busca" },
      campo("busca", "O que você vende", this.campo),
      this.#lista,
      this.#codigo,
      this.#descricao,
      this.#exemplos,
      this.#fala,
    );
  }

  escrever(nome: string): void {
    this.#produto = nome;
    this.campo.value = nome;
    this.#atualizarExemplos();
  }

  mostrarProduto(nome: string, descricaoOficial: string): void {
    if (nome !== this.#produto) this.escrever(nome);
    this.#descricao.textContent = descricaoOficial && "Na tabela oficial: " + descricaoOficial;
    this.#descricao.hidden = !descricaoOficial;
  }

  permitirExemplos(permitir: boolean): void {
    this.#comExemplos = permitir;
    this.#atualizarExemplos();
  }

  #atualizarExemplos(): void {
    this.#exemplos.hidden = !this.#comExemplos || this.#produto !== "" || this.campo.value !== "";
  }

  mostrarCodigo(codigo: string): void {
    this.#codigo.textContent = codigo;
  }

  #ouvirCampo(): void {
    selecionarAoEntrar(this.campo);
    this.campo.addEventListener("input", () => {
      this.#atualizarExemplos();
      void this.#buscar();
    });
    this.campo.addEventListener("focus", () => {
      carregarCatalogo().catch(() => undefined);
      if (ponteiroGrosso()) this.campo.scrollIntoView({ block: "start" });
    });
    this.campo.addEventListener("blur", (evento) => this.#desistirSeOFocoSaiu(evento));
    this.campo.addEventListener("keydown", (evento) => this.#teclar(evento));
  }

  async #buscar(naTabelaOficial = false): Promise<void> {
    const consulta = this.campo.value;
    const vez = ++this.#vez;
    this.#ativa = -1;
    if (consulta.trim().length < 2) return this.#fechar();
    const nossos = populares(POPULARES, consulta);
    this.#foraDaLista = !nossos.length && !ehCodigo(consulta);
    if (this.#foraDaLista && !naTabelaOficial) return this.#mostrar([], "foraDaLista");
    this.#mostrar(nossos, "carregando");
    const lento = setTimeout(() => vez === this.#vez && this.#mostrar(nossos, "lento"), ESPERA_PARA_AVISAR);
    const modulo = await carregarCatalogo().catch(() => null);
    clearTimeout(lento);
    if (!modulo) {
      if (vez === this.#vez) this.#mostrar(nossos, "falhou");
      return;
    }
    await new Promise((resolver) => setTimeout(resolver, ESPERA_DA_DIGITACAO));
    if (vez !== this.#vez) return;
    const achados = modulo.procurar(consulta, this.#acoes.dataDoCatalogo());
    this.#mostrar(juntar(nossos, doCatalogo(achados, consulta, nossos.length > 0)), "pronto");
  }

  #opcao(sugestao: Sugestao, posicao: number): HTMLLIElement {
    const { nome, caminho, tipo, codigo } = sugestao;
    const servico = tipo === "nbs";
    return criar(
      "li",
      {
        class: "opcao",
        role: "option",
        id: idDaSugestao(posicao),
        "aria-selected": "false",
        onclick: () => this.#selecionar(sugestao),
      },
      criar("span", {}, criar("strong", {}, nome), caminho && criar("span", { class: "ajuda" }, caminho)),
      criar(
        "span",
        { class: "codigo" },
        servico ? "Serviço" : "",
        servico && criar("br"),
        formatarCodigo(tipo, codigo),
      ),
    );
  }

  #situacaoDaLista(fase: Fase, quantas: number): HTMLElement[] {
    if (fase === "carregando" || fase === "lento") {
      const esqueletos: HTMLElement[] = [1, 2, 3].map(() => criar("div", { class: "esqueleto" }));
      const demora = "Carregando a tabela oficial (cerca de 200 KB)...";
      return fase === "lento" ? [...esqueletos, criar("p", { class: "aviso-lista" }, demora)] : esqueletos;
    }
    if (fase === "falhou") {
      const tentar = this.#botao("Tentar de novo", () => void this.#buscar(true));
      return [this.#aviso(TABELA_NAO_BAIXOU, tentar)];
    }
    if (quantas) return [];
    const comum = this.#botao("Calcular como venda comum", () => this.#sairDaBusca(this.#acoes.usarVendaComum));
    const remedio = this.#botao("É remédio", () => this.#sairDaBusca(this.#acoes.usarRemedio));
    if (fase === "pronto") return [this.#aviso(NADA_ACHADO, comum, remedio)];
    const procurar = this.#botao("Procurar na tabela oficial", () => void this.#buscar(true));
    return [this.#aviso(FORA_DA_LISTA, procurar, comum, remedio)];
  }

  #botao(rotulo: string, acao: () => void): HTMLButtonElement {
    const onclick = () => {
      this.campo.focus();
      acao();
    };
    return criar("button", { type: "button", onclick }, rotulo);
  }

  #aviso(mensagem: string, ...botoes: HTMLButtonElement[]): HTMLDivElement {
    return criar("div", { class: "aviso-lista" }, criar("p", {}, mensagem), ...botoes);
  }

  #mostrar(sugestoes: Sugestao[], fase: Fase): void {
    if (this.#raiz.activeElement !== this.campo) return;
    const marcada = this.#sugestoes[this.#ativa];
    this.#sugestoes = sugestoes.slice(0, MAXIMO_DE_SUGESTOES);
    this.#ativa = -1;
    const itens = this.#sugestoes.map((sugestao, posicao) => this.#opcao(sugestao, posicao));
    const opcoes = criar("ul", { role: "listbox", id: "lista", "aria-label": "Sugestões" }, ...itens);
    const daTabela = this.#foraDaLista && itens.length > 0;
    this.#lista.replaceChildren(
      ...(daTabela ? [this.#aviso(SO_NA_TABELA_OFICIAL)] : []),
      opcoes,
      ...this.#situacaoDaLista(fase, itens.length),
    );
    this.#lista.hidden = false;
    this.campo.setAttribute("aria-expanded", "true");
    this.campo.removeAttribute("aria-activedescendant");
    const posicao = this.#sugestoes.findIndex(
      ({ nome, codigo }) => nome === marcada?.nome && codigo === marcada.codigo,
    );
    if (posicao >= 0) this.#ativar(posicao);
    if (fase !== "carregando") this.#fala.textContent = this.#falaDaLista(fase, itens.length);
  }

  /** O que o leitor de tela diz quando a lista muda. */
  #falaDaLista(fase: Exclude<Fase, "carregando">, quantas: number): string {
    if (fase === "foraDaLista") return "Nome fora da nossa lista. Aperte Enter para procurar na tabela oficial.";
    if (fase === "falhou") return TABELA_NAO_BAIXOU;
    if (fase === "lento") return "Carregando a tabela oficial.";
    if (!quantas) return NADA_ACHADO;
    const contagem = quantas === 1 ? "1 sugestão" : quantas + " sugestões";
    return this.#foraDaLista ? contagem + " da tabela oficial" : contagem;
  }

  #desistirSeOFocoSaiu({ relatedTarget }: FocusEvent): void {
    const destino = relatedTarget as Node | null;
    if (destino !== this.campo && !this.#lista.contains(destino)) this.#desistir();
  }

  #desistir(): void {
    this.#fechar();
    if (this.#produto) this.escrever(this.#produto);
  }

  #fechar(): void {
    this.#vez++;
    this.#lista.hidden = true;
    this.campo.setAttribute("aria-expanded", "false");
    this.campo.removeAttribute("aria-activedescendant");
  }

  #teclar(evento: KeyboardEvent): void {
    if (evento.key === "Escape") return this.#desistir();
    if (this.#lista.hidden) return;
    const total = this.#sugestoes.length;
    if (evento.key === "Enter") {
      evento.preventDefault();
      if (!total) return void this.#buscar(true);
      if (this.#ativa < 0 && this.#foraDaLista) return this.#ativar(0);
      this.#selecionar(this.#sugestoes[Math.max(0, this.#ativa)]!);
    } else if (total && (evento.key === "ArrowDown" || evento.key === "ArrowUp")) {
      evento.preventDefault();
      const anterior = (this.#ativa <= 0 ? total : this.#ativa) - 1;
      this.#ativar(evento.key === "ArrowDown" ? (this.#ativa + 1) % total : anterior);
    }
  }

  #teclarNaLista(evento: KeyboardEvent): void {
    if (evento.key !== "Escape") return;
    evento.preventDefault();
    evento.stopPropagation();
    this.campo.focus();
    this.#desistir();
  }

  #ativar(posicao: number): void {
    this.#ativa = posicao;
    this.#lista.querySelectorAll("[role=option]").forEach((opcao, indice) => {
      opcao.setAttribute("aria-selected", String(indice === posicao));
      if (indice === posicao) opcao.scrollIntoView({ block: "nearest" });
    });
    this.campo.setAttribute("aria-activedescendant", idDaSugestao(posicao));
  }

  #selecionar(sugestao: Sugestao): void {
    const consulta = this.campo.value;
    const codigoDigitado = /^\d{8}$/.test(consulta.replace(/[.\s]/g, ""));
    const daTabela = this.#foraDaLista || ehCodigo(consulta);
    const escolhida = daTabela ? daTabelaOficial(sugestao, consulta) : sugestao;
    this.escrever(escolhida.nome);
    this.#fechar();
    this.#acoes.selecionar(escolhida, codigoDigitado);
  }

  #sairDaBusca(acao: () => void): void {
    this.#fechar();
    acao();
  }
}
