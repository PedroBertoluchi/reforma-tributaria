import type { Roc } from "@bertoluchi/reforma-tributaria";
import type { Contexto, Nominais, Pedido } from "../motor.js";
import { percentualBr } from "../numeros.js";
import type { Cena } from "./cena.js";

export type LinhaDaMemoria =
  | { tipo: "titulo"; texto: string }
  | { tipo: "paragrafo"; texto: string }
  | { tipo: "baseLegal"; artigo: string; url: string };

export const paragrafo = (texto: string): LinhaDaMemoria => ({ tipo: "paragrafo", texto });

type ContasDoItem = (objeto: Roc["objetos"][number], pedido: Pedido) => LinhaDaMemoria[];

export function porItem(saida: Roc, pedidos: Pedido[], contas: ContasDoItem): LinhaDaMemoria[] {
  return saida.objetos.flatMap((objeto, posicao) => {
    const doItem = contas(objeto, pedidos[posicao]!);
    const titulo: LinhaDaMemoria = { tipo: "titulo", texto: "Item " + (posicao + 1) };
    return pedidos.length > 1 ? [titulo, ...doItem] : doItem;
  });
}

function memoriaDoItem({ motor, data }: Cena, objeto: Roc["objetos"][number], pedido: Pedido): LinhaDaMemoria[] {
  const { cClassTrib } = pedido;
  const linhas = [paragrafo("Tratamento " + cClassTrib + ": " + motor.descricao(cClassTrib, data))];
  const base = motor.nomeado(cClassTrib)?.base;
  if (base) linhas.push({ tipo: "baseLegal", artigo: base.artigo, url: base.link });
  const { IBSCBS, IS } = objeto.tribCalc;
  const memoria = IBSCBS?.memoriaCalculo;
  const contas = [
    { tributo: "CBS", conta: memoria?.cbs },
    { tributo: "IBS do estado", conta: memoria?.ibsUF },
    { tributo: "IBS do município", conta: memoria?.ibsMun },
    { tributo: "Imposto Seletivo", conta: IS?.memoriaCalculo },
  ];
  for (const { tributo, conta } of contas) if (conta) linhas.push(paragrafo(tributo + ": " + conta));
  return linhas;
}

function antesDaReducao({ cbs, ibsEstadual, ibsMunicipal }: Nominais): LinhaDaMemoria {
  return paragrafo(
    "Alíquotas antes da redução: CBS " +
      percentualBr(cbs) +
      ", IBS do estado " +
      percentualBr(ibsEstadual) +
      ", IBS do município " +
      percentualBr(ibsMunicipal) +
      ".",
  );
}

export function memoriaDeCalculo(cena: Cena, contexto: Contexto, pedidos: Pedido[], saida: Roc): LinhaDaMemoria[] {
  const linhas = porItem(saida, pedidos, (objeto, pedido) => memoriaDoItem(cena, objeto, pedido));
  if (contexto.nominais) linhas.push(antesDaReducao(contexto.nominais));
  return linhas;
}
