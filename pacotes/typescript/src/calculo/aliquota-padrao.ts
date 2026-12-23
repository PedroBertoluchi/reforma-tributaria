import type { Decimal } from "../nucleo/decimal.js";
import { erroInterno } from "../nucleo/erros.js";
import { vigente, type Base, type Linha } from "../nucleo/tabelas.js";

const INSTANCIACAO = "Error instantiating class 'br.gov.serpro.rtc.domain.model.dto.AliquotaResultadoDTO'";

function combinar(b: Base, referencia: Linha, propria: Linha | undefined): Decimal | undefined {
  if (referencia["valor"] === null) return undefined;
  const oficial = b.decimal(referencia["valor"]);
  if (oficial.sinal() < 0) return undefined;
  if (!propria) return oficial;
  const forma: unknown = propria["formaAplicacao"];
  if (propria["valor"] === null) return forma === null ? oficial : undefined;
  const valor = b.decimal(propria["valor"]);
  if (valor.sinal() < 0) return undefined;
  const aplicavel = forma === "SUBSTITUICAO" ? valor : forma === "ACRESCIMO" ? oficial.mais(valor) : forma === "DECRESCIMO" ? oficial.menos(valor) : undefined;
  return aplicavel && aplicavel.sinal() >= 0 ? aplicavel : undefined;
}

export function aliquotaAplicavel(b: Base, tributo: number, codigoUf: number | null, municipio: number | null, data: string): Decimal | undefined {
  const achadas = b
    .por("aliquotasReferencia", "tributo", tributo)
    .filter((r) => vigente(r, data))
    .flatMap((r) => {
      const proprias = b.por("aliquotasPadrao", "referencia", r["id"]).filter((p) => p["uf"] === codigoUf && p["municipio"] === municipio && vigente(p, data));
      return proprias.length ? proprias.map((p) => combinar(b, r, p)) : [combinar(b, r, undefined)];
    });
  if (achadas.includes(undefined)) throw erroInterno(INSTANCIACAO);
  if (achadas.length > 1) throw erroInterno(`Query did not return a unique result: ${achadas.length} results were returned`);
  return achadas[0];
}

export function aliquotaPadrao(b: Base, tributo: number, codigoUf: number | null, municipio: number | null, data: string): Decimal {
  const valor = aliquotaAplicavel(b, tributo, codigoUf, municipio, data);
  if (!valor) throw b.erro("AliquotaNaoEncontrada", tributo, codigoUf, municipio, data);
  return valor;
}
