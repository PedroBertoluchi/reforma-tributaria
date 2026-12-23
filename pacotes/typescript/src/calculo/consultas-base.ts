import type { Decimal } from "../nucleo/decimal.js";
import { erroGenerico } from "../nucleo/erros.js";
import { vigente, type Base, type Linha } from "../nucleo/tabelas.js";

export const TRIBUTO = { IS: 1, CBS: 2, IBSUF: 3, IBSMUN: 4 } as const;

export function ufPorSigla(b: Base, sigla: string): number | undefined {
  return b.um("ufs", "sigla", sigla.toUpperCase())?.["codigo"];
}

export function validarLocal(b: Base, uf: string | undefined, municipio: number): string {
  if (uf === undefined) {
    const m = b.um("municipios", "codigo", municipio);
    if (!m) throw b.erro("MunicipioNaoEncontrado", municipio);
    uf = b.um("ufs", "codigo", m["uf"])!["sigla"] as string;
  }
  const codigoUf = ufPorSigla(b, uf);
  if (codigoUf === undefined) throw b.erro("UfNaoEncontrada", uf);
  const m = b.um("municipios", "codigo", municipio);
  if (!m) throw b.erro("MunicipioNaoEncontrado", municipio);
  if (m["uf"] !== codigoUf) throw b.erro("MunicipioNaoPertencente", municipio, uf);
  return uf;
}

export function existeCst(b: Base, cst: string, tributo: number, data: string): boolean {
  return b
    .por("situacoesTributarias", "cst", cst)
    .some((s) => vigente(s, data) && b.por("tributosSituacoes", "situacao", s["id"]).some((t) => t["tributo"] === tributo && vigente(t, data)));
}

export function validarCst(b: Base, cst: string, tributo: number, data: string): void {
  if (!existeCst(b, cst, tributo, data)) throw b.erro("SituacaoTributariaNaoEncontrada", cst, data, tributo === 1 ? "Imposto Seletivo" : "CBS e IBS");
}

export function situacao(b: Base, cst: string, tributo: number, data: string): Linha | undefined {
  return b
    .por("situacoesTributarias", "cst", cst)
    .find((s) => b.por("tributosSituacoes", "situacao", s["id"]).some((t) => t["tributo"] === tributo && vigente(t, data)));
}

export function classificacao(b: Base, codigo: string, tributo: number, data: string): Linha {
  const c = b
    .por("classificacoes", "codigo", codigo)
    .find((l) => vigente(l, data) && b.por("tributosSituacoes", "situacao", l["situacao"]).some((t) => t["tributo"] === tributo && vigente(t, data)));
  if (!c) throw b.erroCom("ClassificacaoTributariaNaoEncontrada", "MESSAGE1", codigo, data, tributo === 1 ? "Imposto Seletivo" : "CBS e IBS");
  return c;
}

export const cstDe = (b: Base, c: Linha): string => b.um("situacoesTributarias", "id", c["situacao"])!["cst"];

export function tratamentoDe(b: Base, idClassificacao: number, data: string): Linha {
  const v = b.um("tratamentosClassificacoes", "classificacao", idClassificacao, data);
  if (!v) throw b.erro("TratamentoClassificacaoNaoEncontrado", idClassificacao, data);
  const t = b.um("tratamentos", "id", v["tratamento"]);
  if (!t) throw b.erro("TratamentoTributarioNaoEncontrado", v["tratamento"]);
  return t;
}

function prefixos(codigo: string): string[] {
  return Array.from({ length: codigo.length }, (_, i) => codigo.slice(0, i + 1));
}

export function temAnexo(b: Base, tipo: "ncm" | "nbs", idClassificacao: number, data: string): boolean {
  return b.por(tipo + "Aplicavel", "classificacao", idClassificacao).some((l) => vigente(l, data));
}

export function criticarAnexo(b: Base, tipo: "ncm" | "nbs", codigo: string, idClassificacao: number, codigoClassificacao: string, data: string): void {
  if (!temAnexo(b, tipo, idClassificacao, data)) return;
  const linhas = b.por(tipo + "Aplicavel", "classificacao", idClassificacao).filter((l) => codigo.startsWith(l[tipo]));
  const excecoes = tipo === "ncm" ? "excecoesNcmAplicavel" : "excecoesNbsAplicavel";
  const falha = b.erro(tipo === "ncm" ? "NcmNaoVinculada" : "NbsNaoVinculada", codigo, codigoClassificacao, "CBS e IBS");
  if (!linhas.some((l) => vigente(l, data))) throw falha;
  const excetuado = linhas.some((l) => b.por(excecoes, "vinculo", l["id"]).some((e) => codigo.startsWith(e[tipo]) && vigente(e, data)));
  const livre = linhas.some((l) => {
    if (!vigente(l, data)) return false;
    const es = b.por(excecoes, "vinculo", l["id"]);
    return es.length === 0 || es.some((e) => !vigente(e, data));
  });
  if (excetuado && !livre) throw falha;
}

function candidatasProduto(b: Base, ncm: string, tabela: "aliquotasAdValoremProduto" | "aliquotasAdRemProduto", data: string): Linha[] {
  const excecoes = tabela === "aliquotasAdRemProduto" ? "excecoesAdRemProduto" : "excecoesAdValoremProduto";
  return prefixos(ncm)
    .reverse()
    .flatMap((p) => b.por(tabela, "ncm", p))
    .filter(
      (l) =>
        vigente(l, data) &&
        !b.por(excecoes, "vinculo", l["id"]).some((e) => vigente(e, data) && (ncm.startsWith(e["ncm"]) || l["ncm"].startsWith(e["ncm"]))),
    );
}

export function adValoremProduto(b: Base, ncm: string, data: string): Decimal | undefined {
  for (const l of candidatasProduto(b, ncm, "aliquotasAdValoremProduto", data)) {
    const a = b.um("aliquotasAdValorem", "id", l["aliquota"]);
    if (a && a["tributo"] === TRIBUTO.IS && a["valor"] !== null) return b.decimal(a["valor"]);
  }
  return undefined;
}

export function incideAdValorem(b: Base, ncm: string, data: string): boolean {
  return b.um("ncm", "codigo", ncm) !== undefined && candidatasProduto(b, ncm, "aliquotasAdValoremProduto", data).some((l) => b.um("aliquotasAdValorem", "id", l["aliquota"])?.["tributo"] === TRIBUTO.IS);
}

export function adRemProduto(b: Base, ncm: string, data: string): { valor: Decimal | undefined; unidade: string | undefined } | undefined {
  for (const l of candidatasProduto(b, ncm, "aliquotasAdRemProduto", data)) {
    const a = b.um("aliquotasAdRem", "id", l["aliquota"]);
    if (a && a["tributo"] === TRIBUTO.IS) {
      return { valor: a["valor"] === null ? undefined : b.decimal(a["valor"]), unidade: b.um("unidadesMedida", "id", a["unidade"])?.["sigla"] };
    }
  }
  return undefined;
}

export function adValoremClassificacao(b: Base, tributo: number, idClassificacao: number, data: string): Decimal | undefined {
  const r = b.por("aliquotasAdValorem", "classificacao", idClassificacao).filter((a) => a["tributo"] === tributo && vigente(a, data));
  if (r.length > 1) throw erroGenerico("Consulta retornou múltiplos valores quando apenas um era esperado.");
  const v = r[0]?.["valor"];
  return v === undefined || v === null ? undefined : b.decimal(v);
}

export function aliquotaReferencia(b: Base, tributo: number, data: string): Decimal | undefined {
  const r = b.por("aliquotasReferencia", "tributo", tributo).find((l) => vigente(l, data));
  return r === undefined || r["valor"] === null ? undefined : b.decimal(r["valor"]);
}

export function redutorCompraGov(b: Base, data: string): Decimal {
  const r = b.linhas("redutoresCompraGovernamental").find((l) => vigente(l, data));
  if (!r) throw new Error("Redutor de compra governamental não encontrada.");
  return b.decimal(r["valor"]);
}

export function transferenciaCbs(b: Base, data: string): Decimal {
  const r = b.linhas("transferenciasCbs").find((l) => vigente(l, data));
  if (!r) throw new Error("Percentual de transferência de CBS para ente federativo não encontrada.");
  return b.decimal(r["valor"]);
}
