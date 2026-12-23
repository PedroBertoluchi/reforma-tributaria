import type { Ajustes, Item } from "../estado.js";
import type { Contexto, Pedido } from "../motor.js";
import { lerQuantidade, lerValor } from "../numeros.js";
import type { Cena } from "./cena.js";
import { alertasDoCodigo, alertasDoSeletivo, notasDoSeletivo, type Nota } from "./observacoes.js";
import { campoDoSeletivo, seletivoDoPedido, type CampoDoSeletivo, type SeletivoCobrado } from "./seletivo.js";
import type { Resolucao } from "./tratamento.js";
import { CAMPOS_OPCIONAIS } from "./validacao.js";

export const VALOR_DE_REFERENCIA = "10000.00";

export interface ItemAvaliado {
  semSeletivo: Pedido;
  pedido: Pedido;
  ajustes: Ajustes;
  campo: CampoDoSeletivo | null;
  quantidade: string;
  alertas: string[];
  notas: Nota[];
  faltaSeletivo: boolean;
  leiDoSeletivo: string;
  simulacao: boolean;
  invalido: boolean;
}

function pedidoDoItem(cena: Cena, item: Item, resolucao: Resolucao): Pedido {
  const { venda, motor, data } = cena;
  const { codigo, cClassTrib } = resolucao;
  const valor = lerValor(venda.valor.texto) ?? VALOR_DE_REFERENCIA;
  const pedido: Pedido = { tipo: codigo ? item.tipo : null, codigo, cClassTrib, valor };
  if (!venda.completo) return pedido;
  const { cst, quantidade, unidade, regular } = venda.opcionais;
  if (cst && item.tratamento) pedido.cst = motor.cst(item.tratamento, data);
  const lida = lerQuantidade(quantidade ?? "");
  if (lida) pedido.quantidade = lida;
  if (unidade) pedido.unidade = unidade;
  if (regular) pedido.regular = regular;
  return pedido;
}

function ajustesDoItem({ venda }: Cena): Ajustes {
  const { opcionais, completo } = venda;
  const doModoCompleto = (digitado: string | undefined): string => (completo ? (digitado ?? "") : "");
  return {
    taxas: { ...venda.taxaSeletivo },
    variante: completo ? venda.variante : "",
    macos: opcionais.macos ?? "1",
    quantidade: doModoCompleto(opcionais.seletivoQuantidade),
    informado: doModoCompleto(opcionais.seletivoInformado),
    adRem: doModoCompleto(opcionais.seletivoAdRem),
    classe: doModoCompleto(opcionais.seletivoClasse),
    base: lerValor(doModoCompleto(opcionais.seletivoBase)) ?? "",
  };
}

function quantidadeDoItem(pedido: Pedido, cobrado: SeletivoCobrado | null, semSeletivo: Pedido): string {
  if (!cobrado?.porMaco) return semSeletivo.quantidade ?? "";
  const macos = pedido.seletivo!.quantidade!;
  return macos === "1" ? "" : macos;
}

function temCampoInvalido({ venda, erros }: Cena, cobrado: SeletivoCobrado | null): boolean {
  if (venda.completo && CAMPOS_OPCIONAIS.some((campo) => erros.has(campo))) return true;
  if (!cobrado) return false;
  return erros.has("taxaSeletivo") || (cobrado.porMaco && erros.has("macos"));
}

function leiDaAliquota(cobrado: SeletivoCobrado | null): string {
  if (!cobrado || cobrado.oficial || cobrado.outraAliquota) return "";
  return cobrado.daLei?.fonte.titulo ?? "";
}

export function avaliarItem(cena: Cena, contexto: Contexto, item: Item, resolucao: Resolucao): ItemAvaliado {
  const { venda, motor, ano } = cena;
  const semSeletivo = pedidoDoItem(cena, item, resolucao);
  const ajustes = ajustesDoItem(cena);
  const { pedido, cobrado } = seletivoDoPedido(motor, contexto, semSeletivo, ajustes, ano);
  const doSeletivo = cobrado ? alertasDoSeletivo(pedido.seletivo!, cobrado, resolucao.cClassTrib) : [];
  const doCodigo = resolucao.codigo && item.tipo === "ncm" ? alertasDoCodigo(resolucao.codigo) : [];
  return {
    semSeletivo,
    pedido,
    ajustes,
    campo: cobrado ? campoDoSeletivo(cena, cobrado) : null,
    quantidade: quantidadeDoItem(pedido, cobrado, semSeletivo),
    alertas: [...doSeletivo, ...doCodigo],
    notas: cobrado ? notasDoSeletivo(cobrado, venda.completo) : [],
    faltaSeletivo: cobrado?.falta ?? false,
    leiDoSeletivo: leiDaAliquota(cobrado),
    simulacao: cobrado?.simulacao ?? false,
    invalido: temCampoInvalido(cena, cobrado),
  };
}
