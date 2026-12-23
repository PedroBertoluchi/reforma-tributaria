import { criticarAnexo, cstDe } from "../calculo/consultas-base.js";
import { erroCampo } from "../nucleo/erros.js";
import { vigente, type Base } from "../nucleo/tabelas.js";
import { exigirData } from "./datas.js";

export type Nomenclatura = "ncm" | "nbs";

export interface TratamentoDoItem {
  cClassTrib: string;
  cst: string;
  nomenclatura: Nomenclatura;
  prefixo: string;
}

function linhasDoCodigo(b: Base, tipo: Nomenclatura, codigo: string, data: string): TratamentoDoItem[] {
  const achados = new Map<string, TratamentoDoItem>();
  for (let n = codigo.length; n > 0; n--) {
    const prefixo = codigo.slice(0, n);
    for (const l of b.por(tipo + "Aplicavel", tipo, prefixo)) {
      if (!vigente(l, data)) continue;
      const c = b.um("classificacoes", "id", l["classificacao"], data);
      if (!c || achados.has(c["codigo"])) continue;
      try {
        criticarAnexo(b, tipo, codigo, c["id"], c["codigo"], data);
      } catch {
        continue;
      }
      achados.set(c["codigo"], { cClassTrib: c["codigo"], cst: cstDe(b, c), nomenclatura: tipo, prefixo });
    }
  }
  return [...achados.values()];
}

export function tratamentosDoItem(b: Base, codigo: string, data: string): TratamentoDoItem[] {
  exigirData(data);
  const limpo = String(codigo).slice(0, 20).replace(/[.\s]/g, "");
  if (!/^\d{2,9}$/.test(limpo)) throw erroCampo(`Código NCM ou NBS inválido: ${String(codigo).slice(0, 40)}`);
  const tipos = (["ncm", "nbs"] as const).filter((t) => b.um(t, "codigo", limpo, data) !== undefined);
  if (!tipos.length) throw b.erro(limpo.length === 9 ? "NbsNaoEncontrada" : "NcmNaoEncontrada", limpo, data);
  return tipos
    .flatMap((t) => linhasDoCodigo(b, t, limpo, data))
    .sort((x, y) => y.prefixo.length - x.prefixo.length || (x.cClassTrib < y.cClassTrib ? -1 : x.cClassTrib > y.cClassTrib ? 1 : 0));
}
