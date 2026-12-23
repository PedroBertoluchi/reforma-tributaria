import { prefixosDe } from "../nucleo/anexos.js";
import type { Decimal } from "../nucleo/decimal.js";
import { erroGenerico } from "../nucleo/erros.js";
import type { LinhaAliquotaAdValorem, LinhaAliquotaDeServico } from "../nucleo/linhas.js";
import { vigente, type TabelasDoMotor } from "../nucleo/tabelas.js";
import { CONSULTA_AMBIGUA } from "./aliquotas-do-tributo.js";

function candidatas(tabelas: TabelasDoMotor, nbs: string, tributo: number, data: string): LinhaAliquotaAdValorem[] {
  if (!tabelas.um("nbs", "codigo", nbs)) return [];
  const excetuada = (linha: LinhaAliquotaDeServico) =>
    tabelas
      .por("excecoesAdValoremServico", "vinculo", linha.id)
      .some(
        (excecao) => vigente(excecao, data) && (nbs.startsWith(excecao.nbs!) || linha.nbs.startsWith(excecao.nbs!)),
      );
  return prefixosDe(nbs)
    .flatMap((prefixo) => tabelas.por("aliquotasAdValoremServico", "nbs", prefixo))
    .filter((linha) => vigente(linha, data) && !excetuada(linha))
    .flatMap((linha) => {
      const aliquota = tabelas.um("aliquotasAdValorem", "id", linha.aliquota);
      return aliquota && aliquota.tributo === tributo ? [aliquota] : [];
    });
}

export function adValoremServico(
  tabelas: TabelasDoMotor,
  nbs: string | undefined,
  tributo: number,
  idClassificacao: number | undefined,
  data: string,
): Decimal | undefined {
  if (nbs === undefined) return undefined;
  const achadas = candidatas(tabelas, nbs, tributo, data).filter(
    (aliquota) => idClassificacao === undefined || aliquota.classificacao === idClassificacao,
  );
  if (achadas.length > 1) throw erroGenerico(CONSULTA_AMBIGUA);
  const valor = achadas[0]?.valor;
  return valor === undefined || valor === null ? undefined : tabelas.decimal(valor);
}

export const incideAdValoremServico = (tabelas: TabelasDoMotor, nbs: string, tributo: number, data: string): boolean =>
  candidatas(tabelas, nbs, tributo, data).length > 0;
