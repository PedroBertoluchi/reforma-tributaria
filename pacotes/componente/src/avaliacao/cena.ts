import { anoDaVenda, dataDaVenda, type Venda } from "../estado.js";
import type { Contexto, Motor } from "../motor.js";
import { validar, type Erros } from "./validacao.js";

export const UF_PADRAO = "DF";

export interface Cena {
  venda: Venda;
  motor: Motor;
  hoje: string;
  data: string;
  ano: number;
  erros: Erros;
}

export function prepararCena(venda: Venda, motor: Motor, hoje: string): Cena {
  const ano = anoDaVenda(venda, hoje);
  return { venda, motor, hoje, data: dataDaVenda(venda, hoje), ano, erros: validar(venda, ano) };
}

export function contextoDaVenda({ venda, motor, data }: Cena): Contexto {
  const uf = venda.uf || UF_PADRAO;
  const municipio = venda.municipio ? Number(venda.municipio) : motor.municipioPadrao(uf);
  const contexto: Contexto = { data, uf, municipio };
  const { hora, compra } = venda.opcionais;
  if (venda.completo && hora) contexto.hora = hora;
  if (venda.completo && compra) contexto.compra = { tpEnteGov: Number(compra) };
  return contexto;
}
