import type { LinhaDaMemoria } from "../avaliacao/memoria.js";
import type { Parte, Recibo } from "../avaliacao/recibo.js";
import { TITULO_DO_RECIBO } from "../textos.js";
import { criar, marcarFoco } from "./dom.js";

export interface MemoriaNaTela {
  aberta: boolean;
  alternar: (aberta: boolean) => void;
}

const COMPLEMENTO_DO_PERCENTUAL = " do valor";

function numeroGrande(texto: string): HTMLElement {
  const numero = criar("strong", { class: "total" }, texto);
  numero.style.setProperty("--letras", String(texto.length));
  return numero;
}

function valorDoImposto({ total, percentual }: Recibo): HTMLElement[] {
  const complemento = total === null ? COMPLEMENTO_DO_PERCENTUAL : percentual + COMPLEMENTO_DO_PERCENTUAL;
  const valor = criar("p", { class: "valor" }, numeroGrande(total ?? percentual), " ", criar("span", {}, complemento));
  return total === null ? [valor, criar("p", {}, "Digite o valor para ver em reais.")] : [valor];
}

function linhaDaParte({ nome, aliquota, valor, lei }: Parte, comValor: boolean): HTMLTableRowElement {
  return criar(
    "tr",
    {},
    criar("th", { scope: "row" }, nome, lei ? criar("span", { class: "lei" }, lei) : null),
    criar("td", {}, aliquota),
    comValor ? criar("td", {}, valor) : null,
  );
}

const linhaDaSoma = (classe: string, nome: string, valor: string): HTMLTableRowElement =>
  criar("tr", { class: classe }, criar("th", { scope: "row", colspan: "2" }, nome), criar("td", {}, valor));

function tabela({ partes, valores, baseDosTributos }: Recibo): HTMLTableElement {
  const somas =
    valores === null
      ? []
      : [
          linhaDaSoma("soma", "Valor da venda", valores.daVenda),
          linhaDaSoma("forte", "Valor com esses impostos", valores.comImpostos),
        ];
  const linhas = partes.map((parte) => linhaDaParte(parte, valores !== null));
  const base = baseDosTributos && criar("tr", { class: "base" }, criar("td", { colspan: "3" }, baseDosTributos));
  return criar("table", {}, criar("tbody", {}, ...linhas, base, ...somas));
}

function linhaDaMemoria(linha: LinhaDaMemoria): HTMLElement {
  if (linha.tipo === "titulo") return criar("strong", {}, linha.texto);
  if (linha.tipo === "paragrafo") return criar("p", {}, linha.texto);
  const link = criar("a", { href: linha.url, target: "_blank", rel: "noopener noreferrer" }, linha.artigo);
  return criar("p", {}, "Base legal: ", link);
}

function memoria(linhas: LinhaDaMemoria[], { aberta, alternar }: MemoriaNaTela): HTMLDetailsElement {
  const detalhes = criar(
    "details",
    { open: aberta },
    marcarFoco("memoria", criar("summary", {}, "Ver a conta passo a passo")),
    criar("div", { class: "memoria" }, ...linhas.map(linhaDaMemoria)),
  );
  detalhes.addEventListener("toggle", () => alternar(detalhes.open));
  return detalhes;
}

export function reciboNaTela(recibo: Recibo, estado: MemoriaNaTela): HTMLDivElement {
  const { simulacao, titulo, isento, simples, semReducao, alertas } = recibo;
  return criar(
    "div",
    { class: "recibo" },
    simulacao ? criar("p", { class: "simulacao" }, "Simulação com alíquota informada por você") : null,
    criar("h2", {}, titulo),
    ...valorDoImposto(recibo),
    simples ? criar("p", { class: "simples" }, simples) : null,
    tabela(recibo),
    isento ? criar("p", {}, "Este item não paga CBS nem IBS com o tratamento aplicado.") : null,
    semReducao !== null ? criar("p", {}, semReducao) : null,
    ...alertas.map((alerta) => criar("p", { class: "alerta" }, alerta)),
    recibo.memoria.length ? memoria(recibo.memoria, estado) : null,
  );
}

export function reciboEmBranco(partes: Parte[], mensagem: string): HTMLDivElement {
  const linhas = partes.map(({ nome, aliquota }) =>
    criar(
      "tr",
      {},
      criar("th", { scope: "row" }, nome),
      criar("td", {}, aliquota),
      criar("td", { class: "em-branco" }),
    ),
  );
  return criar(
    "div",
    { class: "recibo" },
    criar("h2", {}, TITULO_DO_RECIBO),
    criar("p", { class: "valor em-branco", "aria-hidden": "true" }, numeroGrande("R$")),
    criar("table", {}, criar("tbody", {}, ...linhas)),
    criar("p", {}, mensagem),
  );
}
