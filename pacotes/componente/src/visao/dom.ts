import type { Nota } from "../avaliacao/observacoes.js";
import type { Opcao } from "../textos.js";

export type Filho = Node | string | false | null | undefined;

type Atributo = string | number | boolean | ((evento: Event) => void) | undefined;

export function criar<Tag extends keyof HTMLElementTagNameMap>(
  tag: Tag,
  atributos: Record<string, Atributo> = {},
  ...filhos: Filho[]
): HTMLElementTagNameMap[Tag] {
  const elemento = document.createElement(tag);
  for (const [nome, valor] of Object.entries(atributos)) {
    if (valor === undefined || valor === false) continue;
    if (typeof valor === "function") elemento.addEventListener(nome.slice(2), valor);
    else elemento.setAttribute(nome, valor === true ? "" : String(valor));
  }
  elemento.append(...filhos.filter((filho): filho is Node | string => typeof filho === "string" || Boolean(filho)));
  return elemento;
}

export const entrada = (atributos: Record<string, Atributo> = {}): HTMLInputElement =>
  criar("input", { type: "text", autocomplete: "off", ...atributos });

export const entradaDecimal = (tamanho: number, placeholder?: string): HTMLInputElement =>
  entrada({ inputmode: "decimal", maxlength: tamanho, placeholder });

export function campo(id: string, rotulo: string, controle: HTMLElement, ajuda?: string): HTMLDivElement {
  controle.id = id;
  if (ajuda) controle.setAttribute("aria-describedby", id + "-ajuda");
  const descricao = ajuda ? criar("p", { class: "ajuda", id: id + "-ajuda" }, ajuda) : null;
  return criar("div", { class: "campo" }, criar("label", { for: id }, rotulo), controle, descricao);
}

const assinaturas = new WeakMap<HTMLSelectElement, string>();

export function preencherSelect(select: HTMLSelectElement, opcoes: Opcao[], escolhido: string): void {
  const assinatura = JSON.stringify(opcoes);
  if (assinaturas.get(select) !== assinatura) {
    assinaturas.set(select, assinatura);
    select.replaceChildren(...opcoes.map(({ valor, rotulo }) => criar("option", { value: valor }, rotulo)));
  }
  select.value = escolhido;
}

const temFoco = (controle: Element): boolean =>
  (controle.getRootNode() as Partial<ShadowRoot>).activeElement === controle;

export function escreverSeForaDeFoco(controle: HTMLInputElement | HTMLSelectElement, valor: string): void {
  if (!temFoco(controle)) controle.value = valor;
}

export function selecionarAoEntrar(controle: HTMLInputElement): void {
  let entrando = false;
  controle.addEventListener("mousedown", () => (entrando = !temFoco(controle)));
  controle.addEventListener("focus", () => controle.select());
  controle.addEventListener("click", () => {
    if (entrando) controle.select();
    entrando = false;
  });
}

const ATRIBUTO_DE_FOCO = "data-foco";

export const FOCO_DO_OUTRO_CASO = "outro-caso";
export const FOCO_DE_DESFAZER = "desfazer";
export const focoDoItem = (posicao: number): string => "item-" + posicao;
export const focoDaTaxaDoItem = (posicao: number): string => "taxa-item-" + posicao;
export const focoDoModoDeVenda = (posicao: number): string => "modo-de-venda-" + posicao;
export const focoDoTratamento = (cClassTrib: string): string => "tratamento-" + cClassTrib;
export const focoDaTroca = (cClassTrib: string): string => "troca-" + cClassTrib;
export const idDaSugestao = (posicao: number): string => "s" + posicao;

export function marcarFoco<Elemento extends HTMLElement>(chave: string, elemento: Elemento): Elemento {
  elemento.setAttribute(ATRIBUTO_DE_FOCO, chave);
  return elemento;
}

export const chaveDeFoco = (elemento: Element | null): string | null =>
  elemento?.getAttribute(ATRIBUTO_DE_FOCO) ?? null;

export const porFoco = (raiz: ParentNode, chave: string): HTMLElement | null =>
  raiz.querySelector<HTMLElement>("[" + ATRIBUTO_DE_FOCO + '="' + chave + '"]');

export function botaoQuieto(rotulo: string, acao: () => void, chave?: string): HTMLButtonElement {
  const botao = criar("button", { type: "button", class: "quieto", onclick: acao }, rotulo);
  return chave ? marcarFoco(chave, botao) : botao;
}

export const elo = (url: string, titulo: string): HTMLAnchorElement =>
  criar(
    "a",
    { class: "fonte", href: url, target: "_blank", rel: "noopener noreferrer", "aria-label": "Ver a fonte: " + titulo },
    "ver a fonte",
  );

export const textoDaNota = ({ texto, fonte }: Nota): (Node | string)[] =>
  fonte ? [texto, " ", elo(fonte.url, fonte.titulo)] : [texto];

export function marcarErro(controle: HTMLInputElement, mensagem: string): void {
  const caixa = controle.closest(".campo")!;
  const id = controle.id + "-erro";
  caixa.querySelector(":scope > .erro")?.remove();
  if (mensagem) caixa.append(criar("p", { class: "erro", id }, mensagem));
  const ajuda = caixa.querySelector(":scope > .ajuda")?.id;
  const descricao = [ajuda, mensagem ? id : ""].filter(Boolean).join(" ");
  if (descricao) controle.setAttribute("aria-describedby", descricao);
  else controle.removeAttribute("aria-describedby");
  if (mensagem) controle.setAttribute("aria-invalid", "true");
  else controle.removeAttribute("aria-invalid");
}
