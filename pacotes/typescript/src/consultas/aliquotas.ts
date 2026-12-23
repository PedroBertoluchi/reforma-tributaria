import { aliquotaAplicavel, aliquotaReferencia } from "../calculo/aliquotas-do-tributo.js";
import { ufPorSigla } from "../calculo/local.js";
import { TRIBUTO } from "../calculo/situacoes.js";
import { complementosEmbutidos } from "../dados.js";
import { dataValida } from "../nucleo/calendario.js";
import { Decimal } from "../nucleo/decimal.js";
import { erroCampo } from "../nucleo/erros.js";
import { aliquota } from "../nucleo/formato.js";
import { vigente, type TabelasDoMotor } from "../nucleo/tabelas.js";
import { exigirData } from "./datas.js";

/** Tributo de uma alíquota consultada. */
export type SiglaDoTributo = "CBS" | "IBSUF" | "IBSMun";

const TRIBUTOS_DE_ALIQUOTA: { sigla: SiglaDoTributo; id: number }[] = [
  { sigla: "CBS", id: TRIBUTO.CBS },
  { sigla: "IBSUF", id: TRIBUTO.IBSUF },
  { sigla: "IBSMun", id: TRIBUTO.IBSMUN },
];

/** Alíquota publicada fora da base oficial, com a fonte. */
export interface Complemento {
  tributo: SiglaDoTributo;
  valor: string;
  /** Primeiro dia da vigência, AAAA-MM-DD. */
  inicio: string;
  /** Último dia da vigência, AAAA-MM-DD; `null` quando não há fim. */
  fim: string | null;
  fonte: { titulo: string; data: string; url: string };
}

/** Alíquota de um tributo na data, com a origem: base oficial, complemento ou nenhuma. */
export type AliquotaVigente =
  | { tributo: SiglaDoTributo; origem: "oficial"; valor: string }
  | { tributo: SiglaDoTributo; origem: "complemento"; valor: string; fonte: Complemento["fonte"] }
  | { tributo: SiglaDoTributo; origem: "indefinida" };

interface LocalConsultado {
  codigoUf: number | undefined;
  municipio: number | undefined;
}

function conferirLocal(tabelas: TabelasDoMotor, uf: string | undefined, municipio: number | undefined) {
  const codigoUf = uf === undefined ? undefined : ufPorSigla(tabelas, uf);
  if (uf !== undefined && codigoUf === undefined) throw tabelas.erro("UfNaoEncontrada", uf);
  if (municipio === undefined) return { codigoUf, municipio };
  const linha = tabelas.um("municipios", "codigo", municipio);
  if (!linha) throw tabelas.erro("MunicipioNaoEncontrado", municipio);
  if (codigoUf !== undefined && linha.uf !== codigoUf) {
    throw tabelas.erro("MunicipioNaoPertencente", municipio, uf);
  }
  return { codigoUf, municipio };
}

function aliquotaOficial(
  tabelas: TabelasDoMotor,
  tributo: number,
  { codigoUf, municipio }: LocalConsultado,
  data: string,
): Decimal | undefined {
  const estadual = tributo === TRIBUTO.IBSUF;
  const municipal = tributo === TRIBUTO.IBSMUN;
  const semEnte = (estadual && codigoUf === undefined) || (municipal && municipio === undefined);
  if (semEnte) return aliquotaReferencia(tabelas, tributo, data);
  const ente = { codigoUf: estadual ? codigoUf! : null, municipio: municipal ? municipio! : null };
  return aliquotaAplicavel(tabelas, tributo, ente, data);
}

function conferirVigencia({ tributo, inicio, fim }: Complemento): void {
  if (dataValida(inicio) && (fim === null || (dataValida(fim) && inicio <= fim))) return;
  const vigencia = `${inicio} a ${fim}`.slice(0, 40);
  throw erroCampo(`Complemento de ${tributo} com vigência inválida: ${vigencia}`);
}

function valorDoComplemento({ tributo, valor }: Complemento): Decimal {
  if (!/^\d{1,3}(\.\d{1,34})?$/.test(valor)) {
    throw erroCampo(`Complemento de ${tributo} com valor inválido: ${String(valor).slice(0, 40)}`);
  }
  return Decimal.de(valor);
}

export function aliquotasVigentes(
  tabelas: TabelasDoMotor,
  data: string,
  uf?: string,
  municipio?: number,
  complementos: Complemento[] = complementosEmbutidos(),
): AliquotaVigente[] {
  exigirData(data);
  complementos.forEach(conferirVigencia);
  const local = conferirLocal(tabelas, uf, municipio);
  return TRIBUTOS_DE_ALIQUOTA.map(({ sigla, id }) => {
    const oficial = aliquotaOficial(tabelas, id, local, data);
    if (oficial) return { tributo: sigla, origem: "oficial", valor: aliquota(oficial) };
    const extra = complementos.find((complemento) => complemento.tributo === sigla && vigente(complemento, data));
    if (!extra) return { tributo: sigla, origem: "indefinida" };
    const valor = aliquota(valorDoComplemento(extra));
    return { tributo: sigla, origem: "complemento", valor, fonte: extra.fonte };
  });
}

export function localMudaValor(tabelas: TabelasDoMotor, data: string): boolean {
  exigirData(data);
  return tabelas
    .linhas("aliquotasPadrao")
    .some((linha) => vigente(linha, data) && (linha.uf !== null || linha.municipio !== null));
}
