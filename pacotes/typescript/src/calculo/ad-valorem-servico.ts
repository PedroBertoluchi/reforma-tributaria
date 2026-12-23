import type { Decimal } from "../nucleo/decimal.js";
import { erroGenerico } from "../nucleo/erros.js";
import { vigente, type Base, type Linha } from "../nucleo/tabelas.js";

function candidatas(b: Base, nbs: string, tributo: number, data: string): { linha: Linha; aliquota: Linha }[] {
  if (!b.um("nbs", "codigo", nbs)) return [];
  return Array.from({ length: nbs.length }, (_, i) => nbs.slice(0, nbs.length - i))
    .flatMap((prefixo) => b.por("aliquotasAdValoremServico", "nbs", prefixo))
    .filter(
      (l) =>
        vigente(l, data) &&
        !b.por("excecoesAdValoremServico", "vinculo", l["id"]).some((e) => vigente(e, data) && (nbs.startsWith(e["nbs"]) || l["nbs"].startsWith(e["nbs"]))),
    )
    .flatMap((linha) => {
      const aliquota = b.um("aliquotasAdValorem", "id", linha["aliquota"]);
      return aliquota && aliquota["tributo"] === tributo ? [{ linha, aliquota }] : [];
    });
}

export function adValoremServico(b: Base, nbs: string | undefined, tributo: number, classificacao: number | undefined, data: string): Decimal | undefined {
  if (nbs === undefined) return undefined;
  const achadas = candidatas(b, nbs, tributo, data).filter((c) => classificacao === undefined || c.aliquota["classificacao"] === classificacao);
  if (achadas.length > 1) throw erroGenerico("Consulta retornou múltiplos valores quando apenas um era esperado.");
  const v = achadas[0]?.aliquota["valor"];
  return v === undefined || v === null ? undefined : b.decimal(v);
}

export const incideAdValoremServico = (b: Base, nbs: string, tributo: number, data: string): boolean => candidatas(b, nbs, tributo, data).length > 0;
