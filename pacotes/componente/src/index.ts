import { ESTILO, corDoAnfitriao } from "./estilo.js";
import * as L from "./logica.js";
import { aliquotaDoSeletivo, COBRANCA, DATA_BASE, linguagem, Motor, NOME_BASE, POPULARES, type Contexto, type Nominais, type Pedido, type Popular, type Tipo } from "./motor.js";
import { doCatalogo, exemploDaVenda, juntar, populares, type Sugestao } from "./sugestoes.js";

type Periodo = "cobranca" | "hoje" | "outra";

interface Item {
  nome: string;
  tipo: Tipo | null;
  codigo: string;
  opcoes?: Sugestao["opcoes"];
  opcao: number | null;
  tratamento: string;
  servico?: boolean;
}

interface Resolvido {
  codigo: string;
  cClassTrib: string;
  perguntar: "rotulos" | "tratamento" | null;
  opcoes: string[];
  ligados: string[];
  calcula: boolean;
}

interface Ajustes {
  taxas: Record<number, string>;
  variante: string;
  macos: string;
  quantidade: string;
  informado: string;
  adRem: string;
  classe: string;
  base: string;
}

interface Guardado {
  nome: string;
  pedido: Pedido;
  ajustes: Ajustes;
}

interface Exemplo {
  nome: string;
  tipo: string;
  codigo: string;
  cClassTrib: string;
  valor: string;
}

export interface EstadoCalculadora {
  codigo: string;
  tratamento: string;
  valor: string;
  data: string;
  uf: string;
  municipio: string;
  seletivo: string;
  quantidade: string;
  cbs: string;
  ibsEstadual: string;
  ibsMunicipal: string;
}

export interface DetalheCalculo {
  entrada: object | null;
  saida: unknown;
  resumo: L.Resumo;
}

const UFS = "AC AL AM AP BA CE DF ES GO MA MG MS MT PA PB PE PI PR RJ RN RO RR RS SC SE SP TO".split(" ");
const ENTES = ["Não", "União", "Estado", "Distrito Federal", "Município", "Consórcio público", "Comitê Gestor do IBS"];
const ATRIBUTOS = ["tema", "modo", "codigo", "valor", "data", "cor-destaque", "exemplos", "foco-inicial"];
const EXEMPLOS = linguagem.exemplos as Exemplo[];
const CAMPOS_VALIDADOS = ["quantidade", "isQuantidade", "isBase", "isInformado", "isAdRem", "macos", "taxaSeletivo", "cbs", "ibsEstadual", "ibsMunicipal"];
const ERRO_QUANTIDADE = "Use só números, por exemplo 1.000 ou 1,5.";
const ERRO_DINHEIRO = "Use só números, por exemplo 1.234,50.";
const ERRO_PERCENTUAL = "Informe um percentual de 0 a 100, por exemplo 10,4.";
const ERRO_POR_UNIDADE = "Informe um valor de 0 a 100, por exemplo 3,50.";
const MESES = "janeiro fevereiro março abril maio junho julho agosto setembro outubro novembro dezembro".split(" ");
const [ANO_COBRANCA, MES_COBRANCA, DIA_COBRANCA] = COBRANCA.inicio.split("-") as [string, string, string];
const MES_POR_EXTENSO = MESES[Number(MES_COBRANCA) - 1]!;
const DIA_POR_EXTENSO = (DIA_COBRANCA === "01" ? "1º" : String(Number(DIA_COBRANCA))) + " de " + MES_POR_EXTENSO;
const ROTULO_COBRANCA = "A partir de " + (DIA_COBRANCA === "01" ? MES_POR_EXTENSO : DIA_POR_EXTENSO) + " de " + ANO_COBRANCA;

function avisoDe(nome: string, codigo: string): string {
  return (POPULARES as Popular[]).find((p) => p.aviso && (p.nome === nome || (codigo !== "" && (p.codigo === codigo || p.opcoes?.some((o) => o.codigo === codigo)))))?.aviso ?? "";
}

const link = (url: string, titulo: string): HTMLAnchorElement => h("a", { href: url, target: "_blank", rel: "noopener noreferrer", "aria-label": "Ver a fonte: " + titulo }, "ver");

let motorUnico: Motor | undefined;
const motorPadrao = (): Motor => (motorUnico ??= new Motor());

let catalogo: Promise<typeof import("./busca-catalogo.js")> | undefined;
const carregarCatalogo = () =>
  (catalogo ??= import("./busca-catalogo.js").catch((e: unknown) => {
    catalogo = undefined;
    throw e;
  }));

type Filho = Node | string | false | null | undefined;

function h<K extends keyof HTMLElementTagNameMap>(tag: K, atributos: Record<string, unknown> = {}, ...filhos: Filho[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [chave, v] of Object.entries(atributos)) {
    if (v === undefined || v === null || v === false) continue;
    if (chave.startsWith("on")) el.addEventListener(chave.slice(2), v as EventListener);
    else el.setAttribute(chave, v === true ? "" : String(v));
  }
  el.append(...filhos.filter((f): f is Node | string => typeof f === "string" || f instanceof Node));
  return el;
}

const texto = (s: string): Text => document.createTextNode(s);

function campo(id: string, rotulo: string, controle: HTMLElement, ajuda?: string): HTMLDivElement {
  controle.id = id;
  if (ajuda) controle.setAttribute("aria-describedby", id + "-ajuda");
  return h("div", { class: "campo" }, h("label", { for: id }, rotulo), controle, ajuda ? h("p", { class: "ajuda", id: id + "-ajuda" }, ajuda) : null);
}

function opcoesDe(select: HTMLSelectElement, opcoes: [string, string][], valor: string): void {
  const assinatura = opcoes.map((o) => o[0]).join();
  if (select.dataset["assinatura"] !== assinatura) {
    select.dataset["assinatura"] = assinatura;
    select.replaceChildren(...opcoes.map(([v, r]) => h("option", { value: v }, r)));
  }
  select.value = valor;
}

const entrada = (extra: Record<string, unknown> = {}): HTMLInputElement => h("input", { type: "text", autocomplete: "off", ...extra });

export class ElementoCalculadora extends HTMLElement {
  static get observedAttributes(): string[] {
    return ATRIBUTOS;
  }

  #raiz: ShadowRoot;
  #corFolha = new CSSStyleSheet();
  #montado = false;
  #item: Item | null = null;
  #valor = "";
  #virgulaDePonto = false;
  #itensDesenhados: unknown[] = [];
  #periodo: Periodo = "cobranca";
  #dataOutra = "";
  #uf = "";
  #municipio = "";
  #informarLocal = false;
  #trocando = false;
  #nominais: Record<number, Partial<Nominais>> = {};
  #taxaSeletivo: Record<number, string> = {};
  #variante = "";
  #fonteSeletivo: Filho[] = [];
  #taxaPadrao = "";
  #completo: Record<string, string> = {};
  #guardados: Guardado[] = [];
  #removido: { g: Guardado; i: number } | null = null;
  #memoriaAberta = false;
  #sugestoes: Sugestao[] = [];
  #ativa = -1;
  #vez = 0;
  #ultimoEvento = JSON.stringify({ entrada: null, saida: null, resumo: L.resumoVazio() });
  #anuncio = 0;
  #pedidoAtual: Guardado | null = null;
  #tratamentoAtual = "";
  #marcaFaixa = "";
  #el!: Record<string, any>;
  #codigoAtual = "";
  #quantidadeAtual = "";
  #atual: Guardado | null = null;
  #erros = new Map<HTMLInputElement, string>();
  #pedemTaxa = new Set<Guardado>();
  #camposTaxa = new WeakMap<Guardado, HTMLDivElement>();
  #numeroDoCampo = 0;

  constructor() {
    super();
    this.#raiz = this.attachShadow({ mode: "open" });
    const folha = new CSSStyleSheet();
    folha.replaceSync(ESTILO);
    this.#raiz.adoptedStyleSheets = [folha, this.#corFolha];
  }

  get tema(): string { return this.getAttribute("tema") ?? "auto"; }
  set tema(v: string) { this.setAttribute("tema", v); }
  get modo(): string { return this.getAttribute("modo") === "completo" ? "completo" : "simples"; }
  set modo(v: string) { this.setAttribute("modo", v); }
  get codigo(): string { return this.#item?.codigo ?? this.getAttribute("codigo") ?? ""; }
  set codigo(v: string) { this.setAttribute("codigo", v); }
  get valor(): string { return L.lerValor(this.#valor) ?? ""; }
  set valor(v: string) { this.setAttribute("valor", v); }
  get data(): string { return this.#dataAtual(); }
  set data(v: string) { this.setAttribute("data", v); }
  get corDestaque(): string { return this.getAttribute("cor-destaque") ?? ""; }
  set corDestaque(v: string) { this.setAttribute("cor-destaque", v); }
  get exemplos(): boolean { return this.hasAttribute("exemplos"); }
  set exemplos(v: boolean) { this.toggleAttribute("exemplos", Boolean(v)); }
  get focoInicial(): boolean { return this.hasAttribute("foco-inicial"); }
  set focoInicial(v: boolean) { this.toggleAttribute("foco-inicial", Boolean(v)); }

  connectedCallback(): void {
    if (this.#montado) return;
    for (const p of ["tema", "modo", "codigo", "valor", "data", "corDestaque", "exemplos", "focoInicial"]) {
      if (!Object.prototype.hasOwnProperty.call(this, p)) continue;
      const v = (this as any)[p];
      delete (this as any)[p];
      (this as any)[p] = v;
    }
    this.#usarDataPadrao();
    this.#montar();
    this.#montado = true;
    for (const a of ATRIBUTOS) if (this.hasAttribute(a)) this.#aplicar(a);
    this.#atualizar();
    if (this.focoInicial && this.getBoundingClientRect().width > 0 && matchMedia("(min-width:1024px)").matches) this.#el["busca"].focus({ preventScroll: true });
  }

  attributeChangedCallback(nome: string, antes: string | null, depois: string | null): void {
    if (!this.#montado || antes === depois) return;
    this.#aplicar(nome);
    this.#atualizar();
  }

  estado(): EstadoCalculadora {
    return { codigo: this.#codigoAtual || (this.#item?.codigo ?? ""), tratamento: this.#tratamentoAtual, valor: this.valor, data: this.#dataAtual(), uf: this.#uf, municipio: this.#municipio, seletivo: L.lerTaxa(this.#taxaSeletivo[this.#anoAtual()] ?? "") ?? "", quantidade: this.#quantidadeAtual, cbs: this.#digitada("cbs"), ibsEstadual: this.#digitada("ibsEstadual"), ibsMunicipal: this.#digitada("ibsMunicipal") };
  }

  #digitada(chave: keyof Nominais): string {
    return L.lerTaxa(this.#nominais[this.#anoAtual()]?.[chave] ?? "") ?? "";
  }

  cabeNoLink(): boolean {
    if (this.#guardados.length) return false;
    if (this.modo !== "completo") return true;
    if (this.#variante || ["hora", "compra", "unidade", "regular", "isClasse", "isBase", "isInformado", "isAdRem"].some((k) => this.#completo[k])) return false;
    const motor = motorPadrao();
    const data = this.#dataAtual();
    const t = this.#tratamentoAtual;
    return !t || !motor.situacoes(data).some((s) => s.cst === motor.cst(t, data) && s.gIBSCBSMono);
  }

  ultimoCalculo(): DetalheCalculo {
    return JSON.parse(this.#ultimoEvento) as DetalheCalculo;
  }

  definirEstado(estado: Partial<EstadoCalculadora>): void {
    if (!this.#montado) {
      queueMicrotask(() => this.#montado && this.definirEstado(estado));
      return;
    }
    if (typeof estado.data === "string") this.#usarData(estado.data);
    if (typeof estado.uf === "string") this.#uf = UFS.includes(estado.uf) ? estado.uf : "";
    if (estado.municipio !== undefined) this.#municipio = /^\d{7}$/.test(String(estado.municipio)) && this.#uf ? String(estado.municipio) : "";
    if (this.#uf) this.#informarLocal = true;
    const tratamento = typeof estado.tratamento === "string" && /^\d{6}$/.test(estado.tratamento) ? estado.tratamento : "";
    if (typeof estado.codigo === "string" || (tratamento && !this.#item)) this.#usarCodigo(estado.codigo ?? "", tratamento);
    if (typeof estado.valor === "string") this.#usarValor(estado.valor);
    if (typeof estado.seletivo === "string") this.#usarTaxaSeletivo(/^\d{1,3}(\.\d{1,6})?$/.test(estado.seletivo) && L.lerTaxa(estado.seletivo.replace(".", ",")) !== null ? estado.seletivo.replace(".", ",") : "");
    if (estado.quantidade === "") for (const chave of ["quantidade", "isQuantidadeSimples"]) delete this.#completo[chave];
    else if (typeof estado.quantidade === "string" && /^\d{1,13}(\.\d{1,4})?$/.test(estado.quantidade)) this.#completo["quantidade"] = this.#completo["isQuantidadeSimples"] = estado.quantidade.replace(".", ",");
    for (const chave of ["cbs", "ibsEstadual", "ibsMunicipal"] as const) {
      const v = estado[chave];
      if (typeof v !== "string") continue;
      const digitados = (this.#nominais[this.#anoAtual()] ??= {});
      if (L.lerTaxa(v) === null) delete digitados[chave];
      else digitados[chave] = v.replace(".", ",");
    }
    this.#atualizar();
  }

  #aplicar(nome: string): void {
    const v = this.getAttribute(nome) ?? "";
    if (nome === "codigo") this.#usarCodigo(v, "");
    else if (nome === "valor") this.#usarValor(v);
    else if (nome === "data") this.hasAttribute(nome) ? this.#usarData(v) : this.#usarDataPadrao();
    else if (nome === "cor-destaque") this.#usarCor(v);
    else if (nome === "exemplos") this.#el["exemplos"].hidden = !this.exemplos;
  }

  #usarValor(v: string): void {
    this.#valor = /^\d{1,13}(\.\d+)?$/.test(v) ? L.mascararValor(v.replace(/(\.\d{2})\d+$/, "$1").replace(".", ",")) : "";
    this.#virgulaDePonto = false;
    this.#el["valor"].value = this.#valor;
  }

  #usarDataPadrao(): void {
    this.#periodo = L.hojeEmSaoPaulo() < COBRANCA.inicio ? "cobranca" : "hoje";
    this.#dataOutra = "";
  }

  #usarData(v: string): void {
    if (!L.dataValida(v)) return;
    const hoje = L.hojeEmSaoPaulo();
    this.#periodo = v === hoje ? "hoje" : v === COBRANCA.inicio && hoje < COBRANCA.inicio ? "cobranca" : "outra";
    this.#dataOutra = v;
  }

  #usarCor(v: string): void {
    if (!/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(v)) {
      this.#corFolha.replaceSync("");
      return;
    }
    const sobre = L.contraste(v, "#FFFFFF") >= L.contraste(v, "#000000") ? "#FFFFFF" : "#000000";
    this.#corFolha.replaceSync(corDoAnfitriao(v, sobre, L.contraste(v, "#FFFFFF") >= 4.5, L.contraste(v, "#18201E") >= 4.5));
  }

  #usarCodigo(bruto: string, tratamento: string): void {
    const codigo = bruto.replace(/[.\s]/g, "");
    this.#limparItem();
    if (!codigo) {
      if (!tratamento) return;
      this.#item = { nome: "Venda comum", tipo: null, codigo: "", opcao: null, tratamento };
      this.#el["busca"].value = "Venda comum";
      return;
    }
    const tipo: Tipo = codigo.length === 9 ? "nbs" : "ncm";
    const popular = POPULARES.find((p) => p.codigo === codigo);
    const exemplo = EXEMPLOS.find((e) => e.codigo === codigo);
    this.#item = { nome: exemplo?.nome ?? popular?.nome ?? (tipo === "ncm" ? "NCM " : "NBS ") + L.formatarCodigo(tipo, codigo), tipo, codigo: /^\d{8,9}$/.test(codigo) ? codigo : "0", opcao: null, tratamento };
    this.#el["busca"].value = this.#item.nome;
  }

  #limparItem(): void {
    this.#item = null;
    this.#trocando = false;
    this.#taxaSeletivo = {};
    this.#variante = "";
    this.#completo = { hora: this.#completo["hora"] ?? "", compra: this.#completo["compra"] ?? "" };
    if (this.#el) this.#el["busca"].value = "";
  }

  #dataAtual(): string {
    return this.#periodo === "cobranca" ? COBRANCA.inicio : this.#periodo === "hoje" ? L.hojeEmSaoPaulo() : this.#dataOutra;
  }

  #anoAtual(): number {
    const data = this.#dataAtual();
    return L.dataValida(data) && data >= "2026-01-01" ? Number(data.slice(0, 4)) : 2027;
  }

  #usarTaxaSeletivo(taxa: string): void {
    if (taxa.trim()) this.#taxaSeletivo[this.#anoAtual()] = taxa;
    else delete this.#taxaSeletivo[this.#anoAtual()];
  }

  #montar(): void {
    const el: Record<string, any> = (this.#el = {});
    const mudar = (chave: string) => (ev: Event) => {
      this.#completo[chave] = (ev.target as HTMLInputElement).value;
      this.#atualizar();
    };
    const c = (chave: string, controle: HTMLInputElement | HTMLSelectElement) => {
      el[chave] = controle;
      controle.addEventListener(controle instanceof HTMLSelectElement ? "change" : "input", mudar(chave));
      return controle;
    };

    el["busca"] = entrada({ class: "busca principal", role: "combobox", "aria-expanded": "false", "aria-controls": "lista", "aria-autocomplete": "list", placeholder: "Nome do produto ou código", enterkeyhint: "search", maxlength: 200 });
    el["lista"] = h("div", { class: "lista", hidden: true });
    el["contagem"] = h("div", { class: "so-leitor", role: "status" });
    el["busca"].addEventListener("input", () => this.#buscar());
    el["busca"].addEventListener("focus", () => {
      el["busca"].select();
      carregarCatalogo().catch(() => undefined);
      if (matchMedia("(pointer:coarse)").matches) el["busca"].scrollIntoView({ block: "start" });
    });
    el["busca"].addEventListener("blur", () => this.#fecharLista());
    el["busca"].addEventListener("keydown", (ev: KeyboardEvent) => this.#tecla(ev));
    el["lista"].addEventListener("mousedown", (ev: Event) => ev.preventDefault());

    el["exemplos"] = h("div", { class: "campo", hidden: !this.exemplos }, h("p", { class: "ajuda" }, "Ou veja um exemplo:"), h("div", { class: "linha-botoes" }, ...EXEMPLOS.map((e) => h("button", { type: "button", onclick: () => this.#usarExemplo(e) }, e.nome))));
    el["faixa"] = h("div", { class: "coluna" });

    el["valor"] = entrada({ inputmode: "decimal", maxlength: 24 });
    el["valor"].id = "valor";
    el["valor"].setAttribute("aria-describedby", "valor-ajuda");
    el["valor"].addEventListener("input", (ev: InputEvent) => {
      const i: HTMLInputElement = el["valor"];
      const cursor = i.selectionStart ?? i.value.length;
      const depois = i.value.length - cursor;
      const digitado = L.digitarValor({ texto: this.#valor, virgulaDePonto: this.#virgulaDePonto }, i.value, cursor, /^insertFrom/.test(ev.inputType ?? ""));
      this.#valor = digitado.texto;
      this.#virgulaDePonto = digitado.virgulaDePonto;
      i.value = this.#valor;
      const p = Math.max(0, i.value.length - depois);
      i.setSelectionRange(p, p);
      this.#atualizar();
    });
    el["caixaValor"] = h("div", { class: "prefixo" }, h("span", { "aria-hidden": "true" }, "R$"), el["valor"]);
    el["ajudaValor"] = h("p", { class: "ajuda", id: "valor-ajuda" });

    el["periodos"] = h("fieldset", {}, h("legend", {}, "Quando"));
    const segmentos = h("div", { class: "segmentos" });
    const agora = L.hojeEmSaoPaulo();
    const opcoes: [Periodo, string][] = [...(agora < COBRANCA.inicio ? [["cobranca", ROTULO_COBRANCA] as [Periodo, string]] : []), ["hoje", agora < "2027-01-01" ? "Hoje (ano de teste)" : "Hoje"], ["outra", "Outra data"]];
    for (const [v, r] of opcoes) {
      const radio = h("input", { type: "radio", name: "periodo", value: v, onchange: () => { this.#periodo = v; if (v === "outra" && !this.#dataOutra) this.#dataOutra = L.hojeEmSaoPaulo() < COBRANCA.inicio ? COBRANCA.inicio : L.hojeEmSaoPaulo(); this.#atualizar(); } });
      el["periodo-" + v] = radio;
      segmentos.append(h("label", {}, radio, r));
    }
    el["periodos"].append(segmentos);
    el["dataOutra"] = h("input", { type: "date", min: "2026-01-01", max: "2099-12-31" });
    el["dataOutra"].addEventListener("input", () => { this.#dataOutra = el["dataOutra"].value; this.#atualizar(); });
    el["campoData"] = campo("data-venda", "Data da venda", el["dataOutra"]);

    el["linhaLocal"] = h("p", { class: "ajuda" }, "Local: não muda o valor até 2028. ", h("button", { type: "button", class: "quieto", onclick: () => { this.#informarLocal = true; this.#atualizar(); el["uf"].focus(); } }, "Informar mesmo assim"));
    el["uf"] = h("select");
    opcoesDe(el["uf"], [["", "Escolha"], ...UFS.map((u): [string, string] => [u, u])], "");
    el["uf"].addEventListener("change", () => { this.#uf = el["uf"].value; this.#municipio = ""; this.#atualizar(); });
    el["municipio"] = h("select");
    el["municipio"].addEventListener("change", () => { this.#municipio = el["municipio"].value; this.#atualizar(); });
    el["onde"] = h("div", { class: "duas" }, campo("uf", "Estado", el["uf"]), campo("municipio", "Município", el["municipio"]));

    el["modo"] = h("button", { type: "button", class: "quieto", onclick: () => { this.modo = this.modo === "completo" ? "simples" : "completo"; } });

    const bloco = (titulo: string, ...filhos: Filho[]) => h("section", { class: "bloco" }, h("h2", {}, titulo), ...filhos);
    const decimal = (chave: string) => c(chave, entrada({ inputmode: "decimal", maxlength: 20 }) as HTMLInputElement);
    const unidades: [string, string][] = ["UN", "VN", "M3", "KG", "LT"].map((u) => [u, u]);
    const unidade = c("unidade", h("select")) as HTMLSelectElement;
    opcoesDe(unidade, [["", "UN"], ...unidades], "");
    const compra = c("compra", h("select")) as HTMLSelectElement;
    opcoesDe(compra, ENTES.map((r, i): [string, string] => [i ? String(i) : "", r]), "");
    el["filtro"] = entrada({ type: "search" });
    el["filtro"].addEventListener("input", () => this.#atualizar());
    el["cst"] = h("select");
    el["cst"].addEventListener("change", () => { this.#completo["cst"] = el["cst"].value; if (this.#item) this.#item.tratamento = ""; this.#completo["classe"] = ""; this.#atualizar(); });
    el["classe"] = h("select");
    el["classe"].addEventListener("change", () => this.#escolher(el["classe"].value));

    el["variante"] = h("select");
    el["variante"].addEventListener("change", () => { this.#variante = el["variante"].value; this.#taxaSeletivo = {}; this.#atualizar(); });

    el["mais"] = h("details", {}, h("summary", {}, "Mostrar opcionais"), h("div", { class: "coluna" },
      h("div", { class: "duas" }, campo("quantidade", "Quantidade", decimal("quantidade")), campo("unidade", "Unidade", unidade)),
      campo("regular", "Tributação regular (quando há suspensão)", c("regular", h("select"))),
      campo("isClasse", "Classificação do Imposto Seletivo", c("isClasse", h("select"))),
      h("div", { class: "duas" }, campo("isBase", "Base do Seletivo (R$)", decimal("isBase")), campo("isQuantidade", "Quantidade no Seletivo", decimal("isQuantidade")), campo("isInformado", "Seletivo informado (R$)", decimal("isInformado")), campo("isAdRem", "Seletivo por unidade (R$)", decimal("isAdRem")))));

    el["completo"] = h("div", { class: "coluna" },
      bloco("Operação", h("div", { class: "duas" }, campo("hora", "Hora da venda", c("hora", h("input", { type: "time" }))), campo("compra", "Compra governamental", compra))),
      bloco("Item", el["codigoItem"] = h("p", { class: "apoio" }), el["campoVariante"] = campo("variante", "Caso do Imposto Seletivo", el["variante"]), campo("filtro", "Filtrar classificações", el["filtro"]), h("div", { class: "duas" }, campo("cst", "CST", el["cst"]), campo("classe", "Classificação (cClassTrib)", el["classe"])), el["descricaoClasse"] = h("p", { class: "ajuda" }), el["mais"]),
      el["itens"] = h("section", { class: "bloco" }));

    el["saida"] = h("div", { class: "coluna saida" });
    el["recibo"] = h("div", { class: "coluna" });
    el["aliquotas"] = h("section", { class: "bloco" }, h("h2", {}, "Alíquotas usadas (%)"), el["pedeAliquota"] = h("p", { class: "apoio" }));
    const campos = h("div", { class: "duas" });
    for (const [chave, rotulo] of [["cbs", "CBS"], ["ibsEstadual", "IBS do estado"], ["ibsMunicipal", "IBS do município"]] as [keyof Nominais, string][]) {
      const i = entrada({ inputmode: "decimal", maxlength: 8 });
      i.addEventListener("input", () => {
        const ano = this.#anoAtual();
        const digitados = (this.#nominais[ano] ??= {});
        if (i.value.trim()) digitados[chave] = i.value;
        else delete digitados[chave];
        this.#atualizar();
      });
      el[chave] = i;
      el["campo-" + chave] = campo(chave, rotulo, i);
      campos.append(el["campo-" + chave]);
    }
    el["voltar"] = h("button", { type: "button", class: "quieto", onclick: () => { delete this.#nominais[this.#anoAtual()]; this.#atualizar(); } }, "Voltar à oficial");
    el["aliquotas"].append(campos, el["voltar"]);
    el["taxaSeletivo"] = entrada({ inputmode: "decimal", maxlength: 8 });
    el["taxaSeletivo"].addEventListener("input", () => { this.#usarTaxaSeletivo(el["taxaSeletivo"].value); this.#atualizar(); });
    el["taxaSeletivo"].addEventListener("blur", () => { if (!this.#taxaSeletivo[this.#anoAtual()]) el["taxaSeletivo"].value = this.#taxaPadrao; });
    const campoTaxa = campo("taxa-seletivo", "Alíquota do Imposto Seletivo (%)", el["taxaSeletivo"], " ");
    el["ajudaSeletivo"] = campoTaxa.querySelector(".ajuda");
    el["voltarSeletivo"] = h("button", { type: "button", class: "quieto", onclick: () => { this.#usarTaxaSeletivo(""); this.#atualizar(); } }, "Voltar à alíquota da lei");
    el["macos"] = decimal("isQuantidadeSimples");
    el["campoMacos"] = campo("macos", "Maços de 20 cigarros nesta venda", el["macos"]);
    el["campoSeletivo"] = h("div", { class: "campo seletivo" }, campoTaxa, el["campoMacos"], h("div", {}, el["voltarSeletivo"]));
    el["anuncio"] = h("div", { class: "so-leitor", role: "status" });
    el["acoes"] = h("div", { class: "linha-botoes acoes" });
    el["itensRecibo"] = h("section", { class: "itens-recibo", "aria-label": "Itens desta venda", hidden: true });
    el["saida"].append(el["recibo"], el["itensRecibo"], el["acoes"], el["campoSeletivo"], el["aliquotas"], el["anuncio"]);

    const idade = (Date.parse(L.hojeEmSaoPaulo()) - Date.parse(DATA_BASE)) / 86400000;
    const rodape = h("footer", { class: "rodape" }, h("p", {}, "Cálculo independente, sem vínculo com a Receita. Base " + NOME_BASE + ", de " + L.dataBr(DATA_BASE) + "."), idade > 90 ? h("p", {}, "Esta base é de " + L.dataBr(DATA_BASE) + ". Confira se há versão mais nova.") : null);

    this.#raiz.append(h("div", { class: "raiz", lang: "pt-BR" },
      h("div", { class: "grade" },
        h("div", { class: "coluna" },
          h("div", {}, campo("busca", "O que você vende?", el["busca"]), el["lista"], el["contagem"]),
          el["exemplos"], el["faixa"],
          h("div", { class: "campo" }, h("label", { for: "valor" }, "Valor da venda"), el["caixaValor"], el["ajudaValor"]),
          el["periodos"], el["campoData"], el["linhaLocal"], el["onde"], h("div", {}, el["modo"]), el["completo"]),
        el["saida"]),
      rodape));
  }

  #usarExemplo(e: Exemplo): void {
    this.#limparItem();
    this.#item = { nome: e.nome, tipo: e.tipo as Tipo, codigo: e.codigo, opcao: null, tratamento: e.cClassTrib };
    this.#el["busca"].value = e.nome;
    this.#usarValor(e.valor);
    this.#atualizar();
  }

  async #buscar(): Promise<void> {
    const consulta: string = this.#el["busca"].value;
    const vez = ++this.#vez;
    if (consulta.trim().length < 2) return this.#fecharLista();
    const nossos = populares(POPULARES, consulta);
    this.#mostrar(nossos, "carregando");
    const lento = setTimeout(() => vez === this.#vez && this.#mostrar(nossos, "lento"), 4000);
    try {
      const modulo = await carregarCatalogo();
      await new Promise((r) => setTimeout(r, 90));
      if (vez !== this.#vez) return;
      const data = this.#dataAtual();
      const achados = modulo.procurar(consulta, L.dataValida(data) && data >= "2026-01-01" ? data : L.hojeEmSaoPaulo());
      this.#mostrar(juntar(nossos, doCatalogo(achados, consulta)), "pronto");
    } catch {
      if (vez === this.#vez) this.#mostrar(nossos, "falhou");
    } finally {
      clearTimeout(lento);
    }
  }

  #mostrar(sugestoes: Sugestao[], fase: "carregando" | "lento" | "pronto" | "falhou"): void {
    if (this.#raiz.activeElement !== this.#el["busca"]) return;
    this.#sugestoes = sugestoes.slice(0, 7);
    this.#ativa = -1;
    const itens = this.#sugestoes.map((s, i) =>
      h("li", { class: "opcao", role: "option", id: "s" + i, "aria-selected": "false", onclick: () => this.#selecionar(s) },
        h("span", {}, h("strong", {}, s.nome), h("span", { class: "apoio" }, s.caminho)),
        h("span", { class: "codigo" }, s.tipo === "nbs" ? "Serviço" : "", s.tipo === "nbs" ? h("br") : null, L.formatarCodigo(s.tipo, s.codigo))));
    const extra: Filho[] = [];
    if (fase === "carregando" || fase === "lento") {
      extra.push(h("div", { class: "esqueleto" }), h("div", { class: "esqueleto" }), h("div", { class: "esqueleto" }));
      if (fase === "lento") extra.push(h("p", { class: "aviso-lista" }, "Carregando a tabela oficial (cerca de 200 KB)..."));
    }
    if (fase === "falhou") extra.push(h("div", { class: "aviso-lista" }, h("p", {}, "Sem conexão para baixar a tabela de produtos. Os exemplos continuam funcionando."), h("button", { type: "button", onclick: () => void this.#buscar() }, "Tentar de novo")));
    if (fase === "pronto" && !itens.length) extra.push(h("div", { class: "aviso-lista" }, h("p", {}, "Não achamos esse nome. Tente uma palavra mais simples (ex.: o material ou o tipo), use o código NCM da sua nota, ou calcule como venda comum, sem redução."), h("button", { type: "button", onclick: () => this.#vendaComum() }, "Calcular como venda comum")));
    this.#el["lista"].replaceChildren(h("ul", { role: "listbox", id: "lista", "aria-label": "Sugestões" }, ...itens), ...extra);
    this.#el["lista"].hidden = false;
    this.#el["busca"].setAttribute("aria-expanded", "true");
    this.#el["busca"].removeAttribute("aria-activedescendant");
    if (fase === "pronto") this.#el["contagem"].textContent = itens.length === 1 ? "1 sugestão" : itens.length + " sugestões";
  }

  #fecharLista(): void {
    this.#vez++;
    this.#el["lista"].hidden = true;
    this.#el["busca"].setAttribute("aria-expanded", "false");
    this.#el["busca"].removeAttribute("aria-activedescendant");
  }

  #tecla(ev: KeyboardEvent): void {
    if (ev.key === "Escape") return this.#fecharLista();
    const n = this.#sugestoes.length;
    if (this.#el["lista"].hidden || !n) return;
    if (ev.key === "Enter") {
      ev.preventDefault();
      this.#selecionar(this.#sugestoes[Math.max(0, this.#ativa)]!);
    } else if (ev.key === "ArrowDown" || ev.key === "ArrowUp") {
      ev.preventDefault();
      this.#ativa = ev.key === "ArrowDown" ? (this.#ativa + 1) % n : (this.#ativa <= 0 ? n : this.#ativa) - 1;
      this.#el["lista"].querySelectorAll("[role=option]").forEach((o: Element, i: number) => {
        o.setAttribute("aria-selected", String(i === this.#ativa));
        if (i === this.#ativa) o.scrollIntoView({ block: "nearest" });
      });
      this.#el["busca"].setAttribute("aria-activedescendant", "s" + this.#ativa);
    }
  }

  #selecionar(s: Sugestao): void {
    this.#limparItem();
    this.#item = { nome: s.nome, tipo: s.tipo, codigo: s.codigo, opcao: null, tratamento: "", ...(s.opcoes ? { opcoes: s.opcoes } : {}) };
    this.#el["busca"].value = s.nome;
    this.#fecharLista();
    this.#atualizar();
    if (matchMedia("(pointer:coarse)").matches) this.#el["busca"].blur();
  }

  #vendaComum(): void {
    this.#limparItem();
    this.#item = { nome: "Venda comum", tipo: null, codigo: "", opcao: null, tratamento: "000001" };
    this.#el["busca"].value = "Venda comum";
    this.#fecharLista();
    this.#atualizar();
  }

  #escolher(cClassTrib: string): void {
    if (!this.#item) this.#item = { nome: "Venda comum", tipo: null, codigo: "", opcao: null, tratamento: "" };
    this.#item.tratamento = cClassTrib;
    this.#completo["classe"] = cClassTrib;
    this.#trocando = false;
    this.#atualizar();
  }

  #localPadrao(data: string): Contexto {
    return { data, uf: "DF", municipio: motorPadrao().local("DF") };
  }

  #ligados(tipo: Tipo, codigo: string, data: string): { cClassTrib: string; prefixo: string }[] {
    const motor = motorPadrao();
    return motor.ligados(tipo, codigo, data).filter((l) => this.modo === "completo" || !motor.nomeado(l.cClassTrib)?.soCompleto);
  }

  #mesmaConta(tipo: Tipo, opcoes: NonNullable<Item["opcoes"]>, data: string): boolean {
    const motor = motorPadrao();
    const contas = opcoes.map((o) => {
      let k = o.cClassTrib;
      if (!k) {
        const e = L.escolherTratamento(o.codigo, this.#ligados(tipo, o.codigo, data), (n) => motor.nomeado(n));
        if (e.tipo === "perguntar") return "?" + o.codigo;
        k = e.tipo === "aplicar" ? e.cClassTrib : "000001";
      }
      const paga = motor.pagaSeletivo(this.#localPadrao(data), { tipo, codigo: o.codigo, cClassTrib: "000001", valor: "100.00" });
      return k + (paga ? JSON.stringify(aliquotaDoSeletivo(o.codigo, data) ?? o.codigo) : "");
    });
    return new Set(contas).size === 1;
  }

  #queMudam(tipo: Tipo, codigo: string, opcoes: string[], data: string): string[] {
    const contexto = this.#localPadrao(data);
    if (data >= "2027-01-01") contexto.nominais = { cbs: "10", ibsEstadual: "10", ibsMunicipal: "10" };
    const conta = (k: string) => {
      const r = motorPadrao().rodar(contexto, [{ tipo, codigo, cClassTrib: k, valor: "100.00" }]);
      return r.ok ? JSON.stringify(r.saida.total) : k;
    };
    const comum = conta("000001");
    return opcoes.filter((k) => conta(k) !== comum);
  }

  #resolver(data: string): Resolvido {
    const motor = motorPadrao();
    const item = this.#item!;
    let codigo = item.codigo;
    let explicito = item.tratamento;
    if (item.opcoes) {
      let o = item.opcao === null ? undefined : item.opcoes[item.opcao];
      if (!o && !explicito && item.tipo && this.#mesmaConta(item.tipo, item.opcoes, data)) o = item.opcoes[0];
      if (o) {
        codigo = o.codigo;
        explicito ||= o.cClassTrib ?? "";
      } else if (!explicito) {
        const ultima = item.opcoes[item.opcoes.length - 1]!;
        return { codigo: ultima.cClassTrib ? ultima.codigo : "", cClassTrib: "000001", perguntar: "rotulos" as const, opcoes: [] as string[], ligados: [] as string[], calcula: Boolean(ultima.cClassTrib) };
      }
    }
    const ligados = item.tipo ? this.#ligados(item.tipo, codigo, data) : [];
    const lista = ligados.map((l) => l.cClassTrib);
    if (explicito) return { codigo, cClassTrib: explicito, perguntar: null, opcoes: [] as string[], ligados: lista, calcula: true };
    const e = L.escolherTratamento(codigo, ligados, (k) => motor.nomeado(k));
    if (e.tipo === "perguntar") {
      const opcoes = this.#queMudam(item.tipo!, codigo, e.opcoes, data);
      if (opcoes.length) return { codigo, cClassTrib: "000001", perguntar: "tratamento" as const, opcoes, ligados: lista, calcula: true };
    }
    return { codigo, cClassTrib: e.tipo === "aplicar" ? e.cClassTrib : "000001", perguntar: null, opcoes: [] as string[], ligados: lista, calcula: true };
  }

  #faixa(r: Resolvido, data: string): Filho[] {
    const motor = motorPadrao();
    const item = this.#item!;
    const botao = (chave: string, principal: string, apoio: string, acao: () => void, marcado = false, exemplo = "") =>
      h("button", { type: "button", "data-k": chave, onclick: acao, ...(marcado ? { "aria-pressed": "true" } : {}) }, h("span", {}, principal), apoio ? h("span", { class: "apoio" }, apoio) : null, exemplo ? h("span", { class: "apoio" }, exemplo) : null);
    const nome = (k: string) => motor.nomeDoTratamento(k, data);
    if (r.perguntar === "rotulos") {
      return [h("div", { class: "pergunta", role: "group", "aria-label": "Como essa venda acontece?" }, h("strong", {}, "Como essa venda acontece?"), ...item.opcoes!.map((o, i) => botao("o" + i, o.rotulo, o.cClassTrib && o.cClassTrib !== "000001" ? nome(o.cClassTrib) : "", () => { item.opcao = i; this.#atualizar(); }, false, exemploDaVenda(o.cClassTrib, o.rotulo))))];
    }
    if (r.perguntar === "tratamento") {
      return [h("div", { class: "pergunta", role: "group", "aria-label": "Como essa venda acontece?" }, h("strong", {}, "Como essa venda acontece?"), ...r.opcoes.map((k) => botao("t" + k, motor.nomeado(k)?.pergunta ?? nome(k), motor.nomeado(k)?.pergunta ? nome(k) : "", () => this.#escolher(k), false, exemploDaVenda(k, ""))), botao("t000001", "Venda comum, sem redução", "", () => this.#escolher("000001"), false, exemploDaVenda("000001", "")))];
    }
    const comum = r.cClassTrib === "000001";
    const marca = item.nome + r.cClassTrib;
    const nova = marca !== this.#marcaFaixa;
    this.#marcaFaixa = marca;
    const faixa = h("div", { class: nova ? "faixa entra" : "faixa" }, h("div", {}, h("strong", {}, item.nome), h("br"), (comum ? "" : "Aplicado: ") + (comum ? "Venda comum, sem redução" : nome(r.cClassTrib))),
      h("button", { type: "button", class: "quieto", "data-k": "trocar", "aria-expanded": String(this.#trocando), onclick: () => { this.#trocando = !this.#trocando; this.#atualizar(); } }, "Trocar"));
    if (!this.#trocando) return [faixa];
    const chaves = [...new Set([...r.ligados, ...(item.opcoes ?? []).flatMap((o) => (o.cClassTrib && o.codigo === r.codigo ? [o.cClassTrib] : [])), "000001"])];
    return [faixa, h("div", { class: "lista-escolha" },
      ...chaves.map((k) => botao("e" + k, motor.nomeado(k)?.pergunta && k !== "000001" ? motor.nomeado(k)!.pergunta! : nome(k), k === "000001" ? "" : nome(k), () => this.#escolher(k), k === r.cClassTrib)),
      item.opcoes ? botao("refazer", "Escolher de novo como é vendido", "", () => { item.opcao = null; item.tratamento = ""; this.#trocando = false; this.#atualizar(); }) : null,
      botao("especial", "Caso especial (exportação, governo, outros)", "", () => { this.#trocando = false; this.modo = "completo"; this.#atualizar(); }))];
  }

  #atualizar(): void {
    if (!this.#montado) return;
    const foco = (this.#raiz.activeElement as HTMLElement | null)?.dataset["k"];
    try {
      this.#desenhar();
    } catch (e) {
      this.#tratamentoAtual = "";
      const codigo = (e as { codigo?: string }).codigo ?? "";
      const naoAchado = /NaoEncontrada$|CampoInvalido/.test(codigo);
      this.#el["faixa"].replaceChildren();
      this.#falhar(naoAchado ? (this.#item?.tipo === "nbs" ? "nbs-nao-encontrada" : "ncm-nao-encontrada") : "falha");
      this.#emitir(null, null, L.resumoVazio());
    }
    this.#desenharItensDoRecibo();
    for (const chave of CAMPOS_VALIDADOS) this.#marcar(this.#el[chave], this.#erros.get(this.#el[chave]) ?? "");
    if (foco) this.#raiz.querySelector<HTMLElement>('[data-k="' + foco + '"]')?.focus({ preventScroll: true });
  }

  #falhar(tipo: string, detalhe = ""): void {
    const t = L.traduzirErro(tipo, detalhe);
    this.#el["acoes"].replaceChildren();
    this.#silenciar();
    this.#el["recibo"].replaceChildren(h("div", { class: "falha", role: "alert" }, h("p", {}, h("strong", {}, "Não calculado. "), t.texto),
      t.tecnico ? h("div", { class: "linha-botoes" }, h("button", { type: "button", "data-k": "tentar", onclick: () => this.#atualizar() }, "Tentar de novo"), h("a", { href: L.REPOSITORIO + "/issues", target: "_blank", rel: "noopener" }, "Avisar no GitHub")) : null,
      h("p", { class: "apoio" }, "Detalhe: " + t.codigo)));
  }

  #aviso(mensagem: string, ...extra: Filho[]): void {
    this.#el["recibo"].replaceChildren(h("div", { class: "coluna aviso" }, h("p", { class: "apoio" }, mensagem), ...extra.filter((f): f is Node => f instanceof Node)));
    this.#el["acoes"].replaceChildren();
    this.#silenciar();
  }

  #silenciar(): void {
    clearTimeout(this.#anuncio);
    this.#el["anuncio"].textContent = "";
  }

  #validar(): void {
    const el = this.#el;
    const x = this.#completo;
    const ano = this.#anoAtual();
    this.#erros.clear();
    const conferir = (chave: string, digitado: string | undefined, vale: (t: string) => boolean, mensagem: string) => {
      if (digitado?.trim() && !vale(digitado)) this.#erros.set(el[chave], mensagem);
    };
    const quantidade = (t: string) => L.lerQuantidade(t) !== null;
    const taxa = (t: string) => L.lerTaxa(t) !== null;
    conferir("quantidade", x["quantidade"], quantidade, ERRO_QUANTIDADE);
    conferir("isQuantidade", x["isQuantidade"], quantidade, ERRO_QUANTIDADE);
    conferir("macos", x["isQuantidadeSimples"], (t) => Number(L.lerQuantidade(t)) > 0, ERRO_QUANTIDADE);
    conferir("isBase", x["isBase"], L.dinheiroValido, ERRO_DINHEIRO);
    conferir("isInformado", x["isInformado"], L.dinheiroValido, ERRO_DINHEIRO);
    conferir("isAdRem", x["isAdRem"], taxa, ERRO_POR_UNIDADE);
    conferir("taxaSeletivo", this.#taxaSeletivo[ano], taxa, ERRO_PERCENTUAL);
    for (const chave of ["cbs", "ibsEstadual", "ibsMunicipal"] as const) conferir(chave, this.#nominais[ano]?.[chave], taxa, ERRO_PERCENTUAL);
  }

  #marcar(controle: HTMLInputElement, mensagem: string): void {
    const caixa = controle.closest(".campo")!;
    const id = controle.id + "-erro";
    caixa.querySelector(":scope > .erro")?.remove();
    if (mensagem) caixa.append(h("p", { class: "erro", id }, mensagem));
    const descricao = [caixa.querySelector(":scope > .ajuda")?.id, mensagem ? id : ""].filter(Boolean).join(" ");
    if (descricao) controle.setAttribute("aria-describedby", descricao);
    else controle.removeAttribute("aria-describedby");
    if (mensagem) controle.setAttribute("aria-invalid", "true");
    else controle.removeAttribute("aria-invalid");
  }

  #seletivo(contexto: Contexto, base: Pedido, a: Ajustes, ano: number) {
    const motor = motorPadrao();
    const pedido: Pedido = { ...base };
    const sobre = a.base || pedido.valor;
    if (a.classe && ano >= 2027) pedido.seletivo = { cst: motor.cstSeletivo(a.classe, contexto.data), cClassTrib: a.classe, base: sobre };
    if (!motor.pagaSeletivo(contexto, pedido)) return { pedido, paga: null };
    const seletivo = (pedido.seletivo ??= { cst: "000", cClassTrib: "000001", base: sobre });
    const info = pedido.codigo ? aliquotaDoSeletivo(pedido.codigo, contexto.data) : null;
    const semFixo = info && "origem" in info ? info : null;
    const doDado = info && !("origem" in info) ? info : null;
    const oficial = motor.oficialDoSeletivo(contexto, pedido);
    const variantes = oficial ? [] : doDado?.variantes ?? [];
    const variante = variantes[Number(a.variante) - 1];
    const escolhida = variante ?? doDado;
    const padrao = oficial?.adValorem ?? escolhida?.adValorem ?? "";
    const digitada = L.lerTaxa(a.taxas[ano] ?? "");
    const outra = digitada !== null && (padrao === "" || Number(digitada) !== Number(padrao));
    const adRemDado = oficial?.adRem || (escolhida?.adRem ?? "");
    const adRemDigitado = L.lerTaxa(a.adRem);
    const porMaco = Boolean(adRemDado) && doDado?.unidade === "VN";
    if (digitada !== null) seletivo.adValorem = digitada;
    else if (!oficial && padrao !== "") seletivo.adValorem = padrao;
    if (adRemDigitado !== null) seletivo.adRem = adRemDigitado;
    else if (!oficial && adRemDado) seletivo.adRem = adRemDado;
    if (adRemDado && doDado?.unidade) {
      seletivo.unidade = doDado.unidade;
      const macos = L.lerQuantidade(a.macos);
      seletivo.quantidade = macos && Number(macos) > 0 ? macos : "1";
    }
    const quantidade = L.lerQuantidade(a.quantidade);
    if (quantidade) seletivo.quantidade = quantidade;
    const informado = L.lerValor(a.informado);
    if (informado) seletivo.impostoInformado = informado;
    const falta = digitada === null && padrao === "" && !adRemDado && adRemDigitado === null;
    const simulacao = outra || (adRemDigitado !== null && Number(adRemDigitado) !== Number(adRemDado || "0"));
    return { pedido, paga: { semFixo, doDado, oficial, variantes, variante, padrao, adRemDado, porMaco, outra, falta, simulacao } };
  }

  #desenhar(): void {
    const motor = motorPadrao();
    const el = this.#el;
    const completo = this.modo === "completo";
    let data = this.#dataAtual();
    const dataOk = L.dataValida(data) && data >= "2026-01-01";
    const ano = this.#anoAtual();
    const digitados = this.#nominais[ano] ?? {};
    this.#validar();
    this.#codigoAtual = "";
    this.#quantidadeAtual = "";
    this.#atual = null;
    this.#pedemTaxa.clear();

    for (const p of ["cobranca", "hoje", "outra"]) if (el["periodo-" + p]) el["periodo-" + p].checked = this.#periodo === p;
    el["campoData"].hidden = this.#periodo !== "outra";
    if (el["dataOutra"].value !== this.#dataOutra && this.#raiz.activeElement !== el["dataOutra"]) el["dataOutra"].value = this.#dataOutra;
    const localObrigatorio = ano >= 2029;
    const mostraLocal = localObrigatorio || completo || this.#informarLocal;
    el["linhaLocal"].hidden = mostraLocal;
    el["onde"].hidden = !mostraLocal;
    el["uf"].value = this.#uf;
    opcoesDe(el["municipio"], [["", this.#uf ? "Escolha" : "Escolha o estado antes"], ...(this.#uf ? motor.municipios(this.#uf).map((m): [string, string] => [String(m.codigo), m.nome]) : [])], this.#municipio);
    el["modo"].textContent = completo ? "Voltar ao modo simples" : "Modo completo (para contador)";
    el["completo"].hidden = !completo;
    el["ajudaValor"].textContent = "Sem os impostos. CBS e IBS entram por cima." + (ano === 2027 || ano === 2028 ? " ICMS e ISS também ficam fora desta conta." : "");
    el["busca"].classList.toggle("principal", !this.#item);
    el["caixaValor"].classList.toggle("principal", Boolean(this.#item) && !this.#valor);
    el["campoSeletivo"].hidden = true;
    el["aliquotas"].hidden = true;
    el["campoVariante"].hidden = true;
    this.#fonteSeletivo = [];
    this.#pedidoAtual = null;

    if (!dataOk) {
      el["faixa"].replaceChildren();
      this.#tratamentoAtual = "";
      this.#aviso(data ? "Escolha uma data a partir de 01/01/2026." : "Informe a data da venda.");
      this.#desenharCompleto(null, data);
      return this.#emitir(null, null, L.resumoVazio());
    }

    const r = this.#item ? this.#resolver(data) : null;
    el["faixa"].replaceChildren(...(r ? this.#faixa(r, data) : []).filter((f): f is Node => f instanceof Node));
    this.#tratamentoAtual = r && !r.perguntar ? r.cClassTrib : r?.perguntar === "rotulos" && r.calcula ? "000001" : "";
    this.#codigoAtual = r?.codigo ?? "";
    this.#desenharCompleto(r, data);
    this.#desenharItens();
    const avisoDoItem = r ? avisoDe(this.#item!.nome, r.codigo) : "";
    if (avisoDoItem) el["faixa"].append(h("p", { class: "alerta" }, avisoDoItem));

    if (data >= "2027-01-01" && data < COBRANCA.inicio) {
      this.#aviso(COBRANCA.antes,
        h("p", { class: "nota" }, COBRANCA.texto + " ", link(COBRANCA.fonte.url, COBRANCA.fonte.titulo)),
        h("div", {}, h("button", { type: "button", "data-k": "cobranca", onclick: () => { this.#periodo = "cobranca"; if (this.#dataAtual() < COBRANCA.inicio) this.#periodo = "outra"; this.#atualizar(); } }, "Ver a partir de " + DIA_POR_EXTENSO)));
      return this.#emitir(null, null, L.resumoVazio());
    }

    if (!r && !this.#guardados.length) {
      this.#aviso("O resultado aparece aqui, enquanto você digita.");
      return this.#emitir(null, null, L.resumoVazio());
    }
    if (r && !r.calcula) {
      this.#aviso("Escolha uma opção para ver o imposto.");
      return this.#emitir(null, null, L.resumoVazio());
    }

    const uf = this.#uf || "DF";
    const contexto: Contexto = { data, uf, municipio: this.#municipio ? Number(this.#municipio) : motor.local(uf) };
    if (completo && this.#completo["hora"]) contexto.hora = this.#completo["hora"];
    if (completo && this.#completo["compra"]) contexto.compra = { tpEnteGov: Number(this.#completo["compra"]) };

    const valor = L.lerValor(this.#valor);
    let pedido: Pedido | null = null;
    let semSeletivo: Pedido | null = null;
    let ajustes: Ajustes | null = null;
    let faltaSeletivo = false;
    let invalido = false;
    const notas: string[] = [];
    let simulacaoDoItem = false;
    if (r) {
      const item = this.#item!;
      semSeletivo = { tipo: r.codigo ? item.tipo : null, codigo: r.codigo, cClassTrib: r.cClassTrib, valor: valor ?? "10000.00" };
      const x = this.#completo;
      const so = (k: string) => (completo ? (x[k] ?? "") : "");
      if (completo) {
        if (x["cst"] && item.tratamento) semSeletivo.cst = motor.cst(item.tratamento, data);
        const q = L.lerQuantidade(x["quantidade"] ?? "");
        if (q) semSeletivo.quantidade = this.#quantidadeAtual = q;
        if (x["unidade"]) semSeletivo.unidade = x["unidade"];
        if (x["regular"]) semSeletivo.regular = x["regular"];
        invalido = ["quantidade", "isQuantidade", "isBase", "isInformado", "isAdRem"].some((k) => this.#erros.has(el[k]));
      }
      ajustes = { taxas: { ...this.#taxaSeletivo }, variante: completo ? this.#variante : "", macos: x["isQuantidadeSimples"] ?? "1", quantidade: so("isQuantidade"), informado: so("isInformado"), adRem: so("isAdRem"), classe: so("isClasse"), base: L.lerValor(so("isBase")) ?? "" };
      const calculado = this.#seletivo(contexto, semSeletivo, ajustes, ano);
      pedido = calculado.pedido;
      const paga = calculado.paga;
      if (paga) {
        const { semFixo, doDado, oficial, variantes, variante, padrao, adRemDado, porMaco, outra } = paga;
        const seletivo = pedido.seletivo!;
        if (completo && variantes.length) {
          el["campoVariante"].hidden = false;
          opcoesDe(el["variante"], [["", "Regra geral (" + L.percentualBr(doDado!.adValorem) + ")"], ...variantes.map((v, i): [string, string] => [String(i + 1), v.condicao + " (" + L.percentualBr(v.adValorem) + ")"])], variante ? this.#variante : "");
        }

        el["campoSeletivo"].hidden = false;
        this.#taxaPadrao = padrao ? L.decimalBr(padrao) : "";
        if (this.#raiz.activeElement !== el["taxaSeletivo"]) el["taxaSeletivo"].value = this.#taxaSeletivo[ano] || this.#taxaPadrao;
        el["voltarSeletivo"].hidden = !outra || padrao === "";
        const fonte = semFixo?.fonte ?? (oficial ? null : doDado?.fonte ?? null);
        el["ajudaSeletivo"].replaceChildren(
          texto(semFixo ? semFixo.texto + " Informe o percentual deste veículo. " : oficial ? "Alíquota da base oficial. Altere só para testar outro valor." : doDado ? fonte!.titulo + ". Altere só para testar outro valor. " : "A base oficial ainda não traz essa alíquota. Informe a que quer testar."),
          ...(fonte ? [link(fonte.url, fonte.titulo)] : []));

        const macosInvalido = this.#erros.has(el["macos"]);
        el["campoMacos"].hidden = !porMaco || (completo && !macosInvalido);
        if (this.#raiz.activeElement !== el["macos"]) el["macos"].value = this.#completo["isQuantidadeSimples"] ?? "1";
        invalido ||= this.#erros.has(el["taxaSeletivo"]) || (porMaco && macosInvalido);
        if (porMaco) this.#quantidadeAtual = seletivo.quantidade === "1" ? "" : seletivo.quantidade!;

        if (adRemDado && doDado?.unidade) notas.push("Inclui " + L.percentualBr(seletivo.adValorem ?? padrao) + " sobre o valor e mais " + L.moedaBr(seletivo.adRem ?? adRemDado) + " por maço de 20 (" + L.decimalBr(seletivo.quantidade!) + " nesta conta).");
        faltaSeletivo = paga.falta;
        simulacaoDoItem = paga.simulacao;
        if (!faltaSeletivo && fonte && doDado) {
          this.#fonteSeletivo = [h("p", { class: "nota" }, "Imposto Seletivo: " + fonte.titulo + ". ", link(fonte.url, fonte.titulo))];
          if (doDado.condicao && !completo) this.#fonteSeletivo.push(h("p", { class: "nota" }, "O Imposto Seletivo pode mudar: " + doDado.condicao));
        }
        if (semFixo && !faltaSeletivo) this.#fonteSeletivo = [h("p", { class: "nota" }, semFixo.texto + " ", link(semFixo.fonte.url, semFixo.fonte.titulo))];
        if (r.cClassTrib === "200015") notas.push("Para táxi e pessoa com deficiência, o Imposto Seletivo também é zero quando o benefício é reconhecido (Lei 15.588/2026, art. 20, I): informe 0. Para pessoa com deficiência, CBS e IBS zeram só até R$ 70.000 da operação (LC 214/2025, art. 149); esta conta zera o valor todo.");
      }
      if (r.codigo && item.tipo === "ncm" && /^(2207|2710|2711|3826)/.test(r.codigo)) notas.push("Se for combustível, esta conta não vale: combustíveis têm regime próprio (LC 214, art. 172).");
    }

    const semTaxa: string[] = [];
    let simulacaoDosGuardados = false;
    const doGuardado: Pedido[] = this.#guardados.map((g) => {
      const calculado = this.#seletivo(contexto, g.pedido, g.ajustes, ano);
      const digitada = g.ajustes.taxas[ano];
      if (calculado.paga) {
        if (calculado.paga.falta || digitada !== undefined) this.#pedemTaxa.add(g);
        if (calculado.paga.falta) semTaxa.push(g.nome);
        invalido ||= digitada !== undefined && L.lerTaxa(digitada) === null;
        simulacaoDosGuardados ||= calculado.paga.simulacao;
      }
      return calculado.pedido;
    });

    const vigentes = motor.aliquotas(data, uf, contexto.municipio);
    const chaves = ["cbs", "ibsEstadual", "ibsMunicipal"] as const;
    const faltam: string[] = [];
    const nominais = {} as Nominais;
    let editado = false;
    chaves.forEach((chave, i) => {
      const v = vigentes[i]!;
      const oficial = v.origem === "indefinida" ? "" : v.valor;
      const digitado = digitados[chave];
      const lido = digitado === undefined ? null : L.lerTaxa(digitado);
      nominais[chave] = lido ?? (digitado === undefined ? oficial : "");
      if (ano >= 2027 && !nominais[chave] && !this.#erros.has(el[chave])) faltam.push(["CBS", "IBS do estado", "IBS do município"][i]!);
      if (ano >= 2027 && lido !== null && (!oficial || Number(lido) !== Number(oficial))) editado = true;
      invalido ||= ano >= 2027 && this.#erros.has(el[chave]);
      const campoEl: HTMLInputElement = el[chave];
      const mostrar = digitado ?? (oficial ? L.decimalBr(oficial) : "");
      if (this.#raiz.activeElement !== campoEl) campoEl.value = mostrar;
      el["campo-" + chave].hidden = !completo && oficial !== "" && digitado === undefined;
    });
    if (ano >= 2027) {
      contexto.nominais = nominais;
      const semOficial = vigentes.some((v) => v.origem === "indefinida");
      const comDigitada = chaves.some((chave) => digitados[chave] !== undefined);
      el["aliquotas"].hidden = !(completo || semOficial || comDigitada);
      el["voltar"].hidden = !chaves.some((chave, i) => digitados[chave] !== undefined && vigentes[i]!.origem !== "indefinida");
      el["pedeAliquota"].textContent = faltam.length === 3 ? "As alíquotas de " + ano + " ainda não foram definidas. Informe as que quer testar." : faltam.length ? faltam.join(" e ") + " de " + ano + " ainda não foi definida. Informe a alíquota que quer testar." : "";
    }

    if (localObrigatorio && !this.#municipio) {
      this.#aviso("Escolha o estado e o município: a partir de 2029 o IBS varia por local.");
      return this.#emitir(null, null, L.resumoVazio());
    }
    if (invalido) {
      this.#aviso("Corrija o campo marcado para ver o resultado.");
      if (completo && [...this.#erros.keys()].some((i) => el["mais"].contains(i))) el["mais"].open = true;
      return this.#emitir(null, null, L.resumoVazio());
    }
    if (faltam.length || faltaSeletivo) {
      this.#aviso(faltaSeletivo ? "Este produto paga Imposto Seletivo. Informe a alíquota abaixo para ver o resultado." : "Informe a alíquota abaixo para ver o resultado.");
      return this.#emitir(null, null, L.resumoVazio());
    }
    if (semTaxa.length) {
      this.#aviso(semTaxa.join(", ") + (semTaxa.length > 1 ? " pagam" : " paga") + " Imposto Seletivo e esta data não tem alíquota conhecida. Informe na lista de itens abaixo ou remova o item.");
      return this.#emitir(null, null, L.resumoVazio());
    }

    const temValor = valor !== null && L.centavos(valor) > 0n;
    const pedidos = [...doGuardado];
    const incluido = pedido !== null && (temValor || !pedidos.length);
    if (pedido && incluido) pedidos.push(temValor ? pedido : { ...pedido, valor: "10000.00", ...(pedido.seletivo ? { seletivo: { ...pedido.seletivo, base: "10000.00" } } : {}) });
    const simulacao = (incluido && simulacaoDoItem) || editado || simulacaoDosGuardados;
    if (!incluido) this.#fonteSeletivo = [];
    const calculo = motor.rodar(contexto, pedidos);
    if (!calculo.ok) {
      this.#falhar(calculo.tipo, calculo.detalhe);
      if (/tributacao-regular|quantidade/.test(calculo.tipo + calculo.detalhe)) el["mais"].open = true;
      return this.#emitir(null, null, L.resumoVazio());
    }
    if (semSeletivo && ajustes && temValor) this.#pedidoAtual = this.#atual = { nome: this.#item!.nome, pedido: semSeletivo, ajustes };
    const comValor = temValor || this.#guardados.length > 0;
    const base = L.somar(...pedidos.map((p) => p.valor));
    const resumo = L.resumir(calculo.saida, base, simulacao);
    this.#recibo({ contexto, pedido: incluido ? pedido : null, pedidos, saida: calculo.saida, resumo, base, comValor, notas: incluido ? notas : [], ano, provisorio: incluido && Boolean(r?.perguntar), vigentes });
    this.#emitir(comValor ? calculo.entrada : null, comValor ? calculo.saida : null, comValor ? resumo : { ...L.resumoVazio(), percentual: resumo.percentual, simulacao });
  }

  #recibo(d: { contexto: Contexto; pedido: Pedido | null; pedidos: Pedido[]; saida: any; resumo: L.Resumo; base: string; comValor: boolean; notas: string[]; ano: number; provisorio: boolean; vigentes: ReturnType<Motor["aliquotas"]> }): void {
    const motor = motorPadrao();
    const { resumo, comValor, pedido, saida, ano } = d;
    const varios = d.pedidos.length > 1;
    const tributos = saida.objetos[saida.objetos.length - 1].tribCalc;
    const g = tributos.IBSCBS?.gIBSCBS;
    const efetiva = (grupo: any, p: string): string => (grupo ? L.percentualBr(grupo.gRed?.pAliqEfet ?? grupo[p]) : "");
    const partes: [string, string, string][] = [
      ["CBS (federal)", varios ? "" : efetiva(g?.gCBS, "pCBS"), resumo.cbs],
      ["IBS do estado", varios ? "" : efetiva(g?.gIBSUF, "pIBSUF"), resumo.ibsEstado],
      ["IBS do município", varios ? "" : efetiva(g?.gIBSMun, "pIBSMun"), resumo.ibsMunicipio],
    ];
    if (tributos.IS || L.centavos(resumo.seletivo) > 0n) partes.push(["Imposto Seletivo", tributos.IS?.pIS !== undefined && !varios ? L.percentualBr(tributos.IS.pIS) : "", resumo.seletivo]);
    const percentual = L.percentualBr(resumo.percentual);
    const linhas = partes.map(([nome, aliquota, v]) => h("tr", {}, h("th", { scope: "row" }, nome), h("td", {}, aliquota), comValor ? h("td", {}, L.moedaBr(v)) : null));
    const comCom: Filho[] = [];
    const reduzido = pedido && pedido.cClassTrib !== "000001" && !varios;
    if (reduzido) {
      const sem = motor.rodar(d.contexto, [{ ...pedido, cClassTrib: "000001", cst: "000", regular: undefined as never, valor: d.pedidos[0]!.valor }]);
      if (sem.ok) {
        const s = L.resumir(sem.saida, d.base, false);
        if (L.centavos(s.total) > L.centavos(resumo.total)) comCom.push(h("p", { class: "apoio" }, "Sem essa redução seriam " + (comValor ? L.moedaBr(s.total) : L.percentualBr(s.percentual) + " do valor") + "."));
      }
    }
    const fontes: Filho[] = [];
    if (ano === 2026) fontes.push(h("p", { class: "nota" }, "2026 é ano de teste: CBS 0,9% e IBS 0,1%, sem cobrança para quem cumpre as obrigações."));
    const vistas = new Set<string>();
    for (const v of d.vigentes) {
      if (v.origem !== "complemento" || vistas.has(v.fonte.url) || this.#nominais[ano]?.[v.tributo === "CBS" ? "cbs" : v.tributo === "IBSUF" ? "ibsEstadual" : "ibsMunicipal"] !== undefined) continue;
      vistas.add(v.fonte.url);
      fontes.push(h("p", { class: "nota" }, "Alíquota de " + ano + (v.tributo === "CBS" ? " da CBS: " : " do IBS: ") + v.fonte.titulo + ". ", h("a", { href: v.fonte.url, target: "_blank", rel: "noopener noreferrer", "aria-label": "Ver a fonte: " + v.fonte.titulo }, "ver")));
    }
    const memoria: Filho[] = [];
    for (const [i, o] of (saida.objetos as any[]).entries()) {
      const t = o.tribCalc;
      const p = d.pedidos[i]!;
      const k = p.cClassTrib;
      if (varios) memoria.push(h("strong", {}, "Item " + (i + 1)));
      memoria.push(h("p", {}, "Tratamento " + k + ": " + motor.descricao(k, d.contexto.data)));
      const base = motor.nomeado(k)?.base;
      if (base) memoria.push(h("p", {}, "Base legal: ", h("a", { href: base.link, target: "_blank", rel: "noopener noreferrer" }, base.artigo)));
      const m = t.IBSCBS?.memoriaCalculo;
      for (const [rotulo, frase] of [["CBS", m?.cbs], ["IBS do estado", m?.ibsUF], ["IBS do município", m?.ibsMun], ["Imposto Seletivo", t.IS?.memoriaCalculo]]) if (frase) memoria.push(h("p", {}, rotulo + ": " + frase));
    }
    if (d.contexto.nominais) memoria.push(h("p", {}, "Alíquotas antes da redução: CBS " + L.percentualBr(d.contexto.nominais.cbs) + ", IBS do estado " + L.percentualBr(d.contexto.nominais.ibsEstadual) + ", IBS do município " + L.percentualBr(d.contexto.nominais.ibsMunicipal) + "."));
    const detalhes = h("details", { open: this.#memoriaAberta }, h("summary", { "data-k": "memoria" }, "Como chegamos nesse número"), h("div", { class: "memoria" }, ...memoria));
    detalhes.addEventListener("toggle", () => (this.#memoriaAberta = detalhes.open));

    const zero = L.centavos(resumo.total) === 0n;
    this.#el["recibo"].replaceChildren(h("div", { class: this.#el["recibo"].querySelector(".recibo") ? "recibo" : "recibo entra" },
      resumo.simulacao ? h("span", { class: "etiqueta" }, "Simulação") : null,
      resumo.simulacao ? h("p", { class: "nota" }, "Usa alíquota informada por você.") : null,
      d.provisorio ? h("p", { class: "alerta" }, "Pode pagar menos: responda a pergunta sobre como essa venda acontece.") : null,
      h("h2", {}, varios ? "Imposto nesta venda (" + d.pedidos.length + " itens)" : "Imposto nesta venda"),
      comValor
        ? h("div", { class: "cabeca-total" }, h("span", { class: "total" }, L.moedaBr(resumo.total)), h("span", { class: "apoio" }, percentual + " do valor"))
        : h("div", {}, h("span", { class: "total" }, percentual), h("span", { class: "apoio" }, " do valor"), h("p", { class: "apoio" }, "Digite o valor para ver em reais.")),
      zero ? h("p", {}, "Este item não paga CBS nem IBS com o tratamento aplicado.") : null,
      h("table", {}, h("tbody", {}, ...linhas, comValor ? h("tr", { class: "forte" }, h("th", { scope: "row", colspan: "2" }, "Valor com esses impostos"), h("td", {}, L.moedaBr(L.somar(d.base, resumo.total)))) : null)),
      pedido && !varios ? h("p", { class: "apoio" }, "Tratamento: " + motor.nomeDoTratamento(pedido.cClassTrib, d.contexto.data)) : null,
      ...comCom,
      ...d.notas.map((n) => h("p", { class: "alerta" }, n)),
      d.contexto.data >= COBRANCA.inicio && d.contexto.data.startsWith(ANO_COBRANCA) ? h("p", { class: "nota" }, COBRANCA.texto + " ", link(COBRANCA.fonte.url, COBRANCA.fonte.titulo)) : null,
      ...fontes,
      ...this.#fonteSeletivo,
      h("p", { class: "apoio" }, d.contexto.data < "2027-01-01"
        ? "Em 2026, este teste não vale para quem é do Simples Nacional."
        : "No Simples Nacional, CBS e IBS vão dentro da guia do DAS (no MEI, em valor fixo). Em regra, você não paga esta conta por fora." + (partes.some(([nome]) => nome === "Imposto Seletivo") ? " O Imposto Seletivo é pago à parte." : "")),
      detalhes));

    const acoes: Filho[] = [];
    if (comValor) {
      const copiar = h("button", { type: "button", class: "quieto", "data-k": "copiar" }, "Copiar resultado");
      copiar.addEventListener("click", () => {
        const itens = this.#guardados.length ? [...this.#guardados, ...(this.#atual ? [this.#atual] : [])] : [];
        const titulo = itens.length > 1 ? "Venda com " + itens.length + " itens" : (itens[0]?.nome ?? this.#item?.nome ?? "Venda");
        const corpo = [titulo + " em " + L.dataBr(d.contexto.data) + (resumo.simulacao ? " (simulação)" : ""), ...(itens.length > 1 ? itens.map((g) => g.nome + ": " + L.moedaBr(g.pedido.valor)) : []), "Valor: " + L.moedaBr(d.base), ...partes.map(([n, a, v]) => n + (a ? " " + a : "") + ": " + L.moedaBr(v)), "Imposto: " + L.moedaBr(resumo.total) + " (" + percentual + ")"].join("\n");
        navigator.clipboard?.writeText(corpo).then(() => {
          copiar.textContent = "Copiado";
          setTimeout(() => (copiar.textContent = "Copiar resultado"), 2000);
        }, () => (copiar.textContent = "Não deu para copiar"));
      });
      acoes.push(copiar);
      if (this.modo === "completo") {
        const entradaJson = motor.montar(d.contexto, d.pedidos);
        acoes.push(this.#exportar("Exportar entrada (JSON)", "entrada.json", entradaJson), this.#exportar("Exportar saída (JSON)", "saida.json", saida));
      }
    }
    this.#el["acoes"].replaceChildren(...(acoes as Node[]));
    const frase = comValor ? "Imposto nesta venda: " + L.falar(resumo.total) : "Imposto: " + percentual + " do valor";
    clearTimeout(this.#anuncio);
    this.#anuncio = window.setTimeout(() => (this.#el["anuncio"].textContent = frase), 600);
  }

  #exportar(rotulo: string, arquivo: string, dados: unknown): HTMLButtonElement {
    return h("button", { type: "button", class: "quieto", "data-k": arquivo, onclick: () => {
      const url = URL.createObjectURL(new Blob([JSON.stringify(dados, null, 2)], { type: "application/json" }));
      h("a", { href: url, download: arquivo }).click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } }, rotulo);
  }

  #desenharCompleto(r: { codigo: string; cClassTrib: string } | null, data: string): void {
    if (this.modo !== "completo") return;
    const motor = motorPadrao();
    const el = this.#el;
    const x = this.#completo;
    const dia = L.dataValida(data) && data >= "2026-01-01" ? data : L.hojeEmSaoPaulo();
    const todas = motor.separadas(dia).cbs;
    const atual = r?.cClassTrib ?? x["classe"] ?? "";
    const cst = x["cst"] && !this.#item?.tratamento ? x["cst"] : atual ? motor.cst(atual, dia) : "";
    const filtro = L.normalizar(el["filtro"].value);
    const visiveis = todas.filter((c) => (filtro ? L.normalizar(c.codigo + " " + c.descricao).includes(filtro) : !cst || c.cst === cst));
    const rotulo = (c: { codigo: string; descricao: string }): [string, string] => [c.codigo, c.codigo + " " + c.descricao.slice(0, 70)];
    opcoesDe(el["cst"], [["", "Todas"], ...[...new Set(todas.map((c) => c.cst))].sort().map((v): [string, string] => [v, v])], cst);
    const marcada = visiveis.some((c) => c.codigo === atual) ? atual : "";
    opcoesDe(el["classe"], [["", "Escolha"], ...visiveis.map(rotulo)], marcada);
    el["descricaoClasse"].textContent = atual ? motor.descricao(atual, dia) : "";
    el["codigoItem"].textContent = r?.codigo ? (this.#item?.tipo === "nbs" ? "NBS " : "NCM ") + L.formatarCodigo(this.#item?.tipo ?? null, r.codigo) + ". Para trocar, use a busca. A base de cálculo é o valor da venda." : "Sem código: escolha um produto ou serviço na busca. A base de cálculo é o valor da venda.";
    opcoesDe(el["regular"], [["", "Não se aplica"], ...todas.map(rotulo)], x["regular"] ?? "");
    opcoesDe(el["isClasse"], [["", "Automática"], ...motor.separadas(dia).seletivo.map(rotulo)], x["isClasse"] ?? "");
    for (const chave of ["quantidade", "unidade", "isQuantidade", "isBase", "isInformado", "isAdRem"]) if (this.#raiz.activeElement !== el[chave]) el[chave].value = x[chave] ?? "";
    if (motor.situacoes(dia).some((s) => s.cst === cst && s.gIBSCBSMono)) el["mais"].open = true;
  }

  #desenharItens(): void {
    const el = this.#el;
    if (this.modo !== "completo") return;
    const motor = motorPadrao();
    const cartoes = this.#guardados.map((g, i) => h("details", { class: "cartao" }, h("summary", { "data-k": "item" + i }, h("span", {}, g.nome), h("span", {}, L.moedaBr(g.pedido.valor))), h("div", { class: "coluna" }, h("p", { class: "apoio" }, motor.nomeDoTratamento(g.pedido.cClassTrib, this.#dataAtual() || L.hojeEmSaoPaulo())), h("button", { type: "button", class: "quieto", onclick: () => this.#remover(i) }, "Excluir item"))));
    el["itens"].replaceChildren(h("h2", {}, "Itens"), ...cartoes,
      this.#removido ? h("p", { class: "apoio" }, "Item removido. ", h("button", { type: "button", class: "quieto", "data-k": "desfazer", onclick: () => this.#desfazer() }, "Desfazer")) : texto(""),
      h("button", { type: "button", "data-k": "adicionar", onclick: () => this.#adicionar() }, "Adicionar item"));
  }

  #desenharItensDoRecibo(): void {
    const caixa: HTMLElement = this.#el["itensRecibo"];
    const desfazer = this.modo !== "completo" ? this.#removido : null;
    caixa.hidden = !this.#guardados.length && !desfazer;
    if (caixa.hidden) {
      this.#itensDesenhados = [];
      return caixa.replaceChildren();
    }
    const itens = [...this.#guardados, ...(this.#atual && this.#guardados.length ? [this.#atual] : [])];
    const desenhados = [Boolean(desfazer), ...itens.flatMap((g, i) => [i < this.#guardados.length || this.#pedemTaxa.has(g) ? g : null, g.nome, g.pedido.valor, this.#pedemTaxa.has(g)])];
    if (desenhados.length === this.#itensDesenhados.length && desenhados.every((v, i) => v === this.#itensDesenhados[i])) {
      itens.forEach((g, i) => this.#pedemTaxa.has(g) && this.#campoTaxaDe(g, i));
      return;
    }
    this.#itensDesenhados = desenhados;
    const linhas = itens.map((g, i) => h("li", { class: "linha-item" },
      h("div", {}, h("span", { id: "item-recibo-" + i }, g.nome), h("span", {}, L.moedaBr(g.pedido.valor)),
        h("button", { type: "button", class: "quieto", "data-k": "tirar" + i, "aria-describedby": "item-recibo-" + i, onclick: () => this.#remover(i) }, "Remover")),
      this.#pedemTaxa.has(g) ? this.#campoTaxaDe(g, i) : null));
    caixa.replaceChildren(
      ...(linhas.length ? [h("h2", {}, "Itens desta venda"), h("ul", {}, ...linhas)] : []),
      ...(desfazer ? [h("p", { class: "apoio" }, "Item removido. ", h("button", { type: "button", class: "quieto", "data-k": "desfazer-recibo", onclick: () => this.#desfazer() }, "Desfazer"))] : []));
  }

  #campoTaxaDe(g: Guardado, i: number): HTMLDivElement {
    let caixa = this.#camposTaxa.get(g);
    if (!caixa) {
      const controle = entrada({ inputmode: "decimal", maxlength: 8 });
      controle.addEventListener("input", () => {
        const ano = this.#anoAtual();
        if (controle.value.trim()) g.ajustes.taxas[ano] = controle.value;
        else delete g.ajustes.taxas[ano];
        this.#atualizar();
      });
      caixa = campo("taxa-item-" + ++this.#numeroDoCampo, "Alíquota do Imposto Seletivo de " + g.nome + " (%)", controle);
      this.#camposTaxa.set(g, caixa);
    }
    const controle = caixa.querySelector("input")!;
    const digitada = g.ajustes.taxas[this.#anoAtual()] ?? "";
    controle.dataset["k"] = "taxa-item" + i;
    if (this.#raiz.activeElement !== controle) controle.value = digitada;
    this.#marcar(controle, digitada && L.lerTaxa(digitada) === null ? ERRO_PERCENTUAL : "");
    return caixa;
  }

  #remover(i: number): void {
    const guardado = this.#guardados[i];
    if (guardado) {
      this.#guardados.splice(i, 1);
      this.#removido = { g: guardado, i };
    } else {
      this.#removido = { g: this.#atual!, i };
      this.#limparItem();
      this.#valor = "";
      this.#virgulaDePonto = false;
      this.#el["valor"].value = "";
    }
    this.#atualizar();
    if (!this.#raiz.activeElement) this.#raiz.querySelector<HTMLElement>(this.modo === "completo" ? '[data-k="desfazer"]' : '[data-k="desfazer-recibo"]')?.focus({ preventScroll: true });
  }

  #desfazer(): void {
    const { g, i } = this.#removido!;
    this.#guardados.splice(i, 0, g);
    this.#removido = null;
    this.#atualizar();
    if (!this.#raiz.activeElement) this.#raiz.querySelector<HTMLElement>('[data-k="tirar' + i + '"]')?.focus({ preventScroll: true });
  }

  #adicionar(): void {
    if (!this.#pedidoAtual) {
      this.#el["valor"].focus();
      return;
    }
    this.#guardados.push(this.#pedidoAtual);
    this.#removido = null;
    this.#limparItem();
    this.#valor = "";
    this.#virgulaDePonto = false;
    this.#el["valor"].value = "";
    this.#atualizar();
    this.#el["busca"].focus();
  }

  #emitir(entradaApi: object | null, saida: unknown, resumo: L.Resumo): void {
    const detail: DetalheCalculo = { entrada: entradaApi, saida, resumo };
    const chave = JSON.stringify(detail);
    if (chave === this.#ultimoEvento) return;
    this.#ultimoEvento = chave;
    this.dispatchEvent(new CustomEvent("calculo", { bubbles: true, composed: true, detail }));
  }
}

if (!customElements.get("calculadora-reforma-tributaria")) customElements.define("calculadora-reforma-tributaria", ElementoCalculadora);

declare global {
  interface HTMLElementTagNameMap {
    "calculadora-reforma-tributaria": ElementoCalculadora;
  }
}
