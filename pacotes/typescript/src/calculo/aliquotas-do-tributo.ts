import type { Decimal } from "../nucleo/decimal.js";
import { erroGenerico, erroInterno } from "../nucleo/erros.js";
import type { FormaDeAplicacao, LinhaAliquotaPadrao, LinhaAliquotaReferencia } from "../nucleo/linhas.js";
import { vigente, type TabelasDoMotor } from "../nucleo/tabelas.js";

export const CONSULTA_AMBIGUA = "Consulta retornou múltiplos valores quando apenas um era esperado.";

const INSTANCIACAO = "Error instantiating class 'br.gov.serpro.rtc.domain.model.dto.AliquotaResultadoDTO'";

export interface Ente {
  codigoUf: number | null;
  municipio: number | null;
}

function aplicarForma(forma: FormaDeAplicacao | null, oficial: Decimal, propria: Decimal): Decimal | undefined {
  switch (forma) {
    case "SUBSTITUICAO":
      return propria;
    case "ACRESCIMO":
      return oficial.mais(propria);
    case "DECRESCIMO":
      return oficial.menos(propria);
    default:
      return undefined;
  }
}

function combinar(
  tabelas: TabelasDoMotor,
  referencia: LinhaAliquotaReferencia,
  propria: LinhaAliquotaPadrao | undefined,
): Decimal | undefined {
  if (referencia.valor === null) return undefined;
  const oficial = tabelas.decimal(referencia.valor);
  if (oficial.sinal() < 0) return undefined;
  if (!propria) return oficial;
  if (propria.valor === null) return propria.formaAplicacao === null ? oficial : undefined;
  const valor = tabelas.decimal(propria.valor);
  if (valor.sinal() < 0) return undefined;
  const aplicavel = aplicarForma(propria.formaAplicacao, oficial, valor);
  return aplicavel && aplicavel.sinal() >= 0 ? aplicavel : undefined;
}

export function aliquotaAplicavel(
  tabelas: TabelasDoMotor,
  tributo: number,
  ente: Ente,
  data: string,
): Decimal | undefined {
  const doEnte = (propria: LinhaAliquotaPadrao) =>
    propria.uf === ente.codigoUf && propria.municipio === ente.municipio && vigente(propria, data);
  const achadas = tabelas
    .por("aliquotasReferencia", "tributo", tributo)
    .filter((referencia) => vigente(referencia, data))
    .flatMap((referencia) => {
      const proprias = tabelas.por("aliquotasPadrao", "referencia", referencia.id).filter(doEnte);
      if (!proprias.length) return [combinar(tabelas, referencia, undefined)];
      return proprias.map((propria) => combinar(tabelas, referencia, propria));
    });
  if (achadas.includes(undefined)) throw erroInterno(INSTANCIACAO);
  if (achadas.length > 1) {
    throw erroInterno(`Query did not return a unique result: ${achadas.length} results were returned`);
  }
  return achadas[0];
}

export function aliquotaPadrao(tabelas: TabelasDoMotor, tributo: number, ente: Ente, data: string): Decimal {
  const valor = aliquotaAplicavel(tabelas, tributo, ente, data);
  if (!valor) throw tabelas.erro("AliquotaNaoEncontrada", tributo, ente.codigoUf, ente.municipio, data);
  return valor;
}

export function aliquotaReferencia(tabelas: TabelasDoMotor, tributo: number, data: string): Decimal | undefined {
  const referencia = tabelas.por("aliquotasReferencia", "tributo", tributo).find((linha) => vigente(linha, data));
  if (referencia === undefined || referencia.valor === null) return undefined;
  return tabelas.decimal(referencia.valor);
}

export function adValoremClassificacao(
  tabelas: TabelasDoMotor,
  tributo: number,
  idClassificacao: number,
  data: string,
): Decimal | undefined {
  const achadas = tabelas
    .por("aliquotasAdValorem", "classificacao", idClassificacao)
    .filter((linha) => linha.tributo === tributo && vigente(linha, data));
  if (achadas.length > 1) throw erroGenerico(CONSULTA_AMBIGUA);
  const valor = achadas[0]?.valor;
  return valor === undefined || valor === null ? undefined : tabelas.decimal(valor);
}

export function redutorCompraGov(tabelas: TabelasDoMotor, data: string): Decimal {
  const redutor = tabelas.linhas("redutoresCompraGovernamental").find((linha) => vigente(linha, data));
  if (!redutor) throw new Error("Redutor de compra governamental não encontrada.");
  return tabelas.decimal(redutor.valor);
}

export function transferenciaCbs(tabelas: TabelasDoMotor, data: string): Decimal {
  const transferencia = tabelas.linhas("transferenciasCbs").find((linha) => vigente(linha, data));
  if (!transferencia) throw new Error("Percentual de transferência de CBS para ente federativo não encontrada.");
  return tabelas.decimal(transferencia.valor);
}
