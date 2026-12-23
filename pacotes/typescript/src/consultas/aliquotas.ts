import { aliquotaAplicavel } from "../calculo/aliquota-padrao.js";
import { aliquotaReferencia, TRIBUTO, ufPorSigla } from "../calculo/consultas-base.js";
import { complementosEmbutidos } from "../dados.js";
import { aliquota } from "../nucleo/formato.js";
import type { Base } from "../nucleo/tabelas.js";
import { vigente } from "../nucleo/tabelas.js";
import { Decimal } from "../nucleo/decimal.js";
import { exigirData } from "./datas.js";

export interface Complemento {
  tributo: string;
  valor: string;
  inicio: string;
  fim: string | null;
  fonte: { titulo: string; data: string; url: string };
}
export type AliquotaVigente =
  | { tributo: "CBS" | "IBSUF" | "IBSMun"; origem: "oficial"; valor: string }
  | { tributo: "CBS" | "IBSUF" | "IBSMun"; origem: "complemento"; valor: string; fonte: Complemento["fonte"] }
  | { tributo: "CBS" | "IBSUF" | "IBSMun"; origem: "indefinida" };

function conferirLocal(b: Base, uf: string | undefined, municipio: number | undefined): number | undefined {
  const estado = uf === undefined ? undefined : ufPorSigla(b, uf);
  if (uf !== undefined && estado === undefined) throw b.erro("UfNaoEncontrada", uf);
  if (municipio === undefined) return estado;
  const m = b.um("municipios", "codigo", municipio);
  if (!m) throw b.erro("MunicipioNaoEncontrado", municipio);
  if (estado !== undefined && m["uf"] !== estado) throw b.erro("MunicipioNaoPertencente", municipio, uf);
  return estado;
}

export function aliquotasVigentes(b: Base, data: string, uf?: string, municipio?: number, complementos: Complemento[] = complementosEmbutidos()): AliquotaVigente[] {
  exigirData(data);
  const estado = conferirLocal(b, uf, municipio);
  return (["CBS", "IBSUF", "IBSMun"] as const).map((tributo) => {
    const id = tributo === "CBS" ? TRIBUTO.CBS : tributo === "IBSUF" ? TRIBUTO.IBSUF : TRIBUTO.IBSMUN;
    const semEnte = tributo === "IBSUF" ? estado === undefined : tributo === "IBSMun" && municipio === undefined;
    const oficial = semEnte
      ? aliquotaReferencia(b, id, data)
      : aliquotaAplicavel(b, id, tributo === "IBSUF" ? estado! : null, tributo === "IBSMun" ? municipio! : null, data);
    if (oficial) return { tributo, origem: "oficial", valor: aliquota(oficial) };
    const extra = complementos.find((c) => c.tributo === tributo && vigente(c, data));
    if (extra) return { tributo, origem: "complemento", valor: aliquota(Decimal.de(extra.valor)), fonte: extra.fonte };
    return { tributo, origem: "indefinida" };
  });
}

export function localMudaValor(b: Base, data: string): boolean {
  exigirData(data);
  return b.linhas("aliquotasPadrao").some((l) => vigente(l, data) && (l["uf"] !== null || l["municipio"] !== null));
}
