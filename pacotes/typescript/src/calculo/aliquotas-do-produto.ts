import { prefixosDe } from "../nucleo/anexos.js";
import type { Decimal } from "../nucleo/decimal.js";
import type { LinhaAliquotaDeProduto } from "../nucleo/linhas.js";
import { vigente, type TabelasDoMotor } from "../nucleo/tabelas.js";
import { TRIBUTO } from "./situacoes.js";

const EXCECOES = {
  aliquotasAdValoremProduto: "excecoesAdValoremProduto",
  aliquotasAdRemProduto: "excecoesAdRemProduto",
} as const;

export interface AliquotaAdRem {
  valor: Decimal | undefined;
  unidade: string | undefined;
}

function candidatas(
  tabelas: TabelasDoMotor,
  tabela: keyof typeof EXCECOES,
  ncm: string,
  data: string,
): LinhaAliquotaDeProduto[] {
  const excetuada = (linha: LinhaAliquotaDeProduto) =>
    tabelas
      .por(EXCECOES[tabela], "vinculo", linha.id)
      .some(
        (excecao) => vigente(excecao, data) && (ncm.startsWith(excecao.ncm!) || linha.ncm.startsWith(excecao.ncm!)),
      );
  return prefixosDe(ncm)
    .flatMap((prefixo) => tabelas.por(tabela, "ncm", prefixo))
    .filter((linha) => vigente(linha, data) && !excetuada(linha));
}

export function adValoremProduto(tabelas: TabelasDoMotor, ncm: string, data: string): Decimal | undefined {
  for (const candidata of candidatas(tabelas, "aliquotasAdValoremProduto", ncm, data)) {
    const aliquota = tabelas.um("aliquotasAdValorem", "id", candidata.aliquota);
    if (aliquota && aliquota.tributo === TRIBUTO.IS && aliquota.valor !== null) {
      return tabelas.decimal(aliquota.valor);
    }
  }
  return undefined;
}

export function incideAdValorem(tabelas: TabelasDoMotor, ncm: string, data: string): boolean {
  if (tabelas.um("ncm", "codigo", ncm) === undefined) return false;
  return candidatas(tabelas, "aliquotasAdValoremProduto", ncm, data).some(
    (candidata) => tabelas.um("aliquotasAdValorem", "id", candidata.aliquota)?.tributo === TRIBUTO.IS,
  );
}

export function adRemProduto(tabelas: TabelasDoMotor, ncm: string, data: string): AliquotaAdRem | undefined {
  for (const candidata of candidatas(tabelas, "aliquotasAdRemProduto", ncm, data)) {
    const aliquota = tabelas.um("aliquotasAdRem", "id", candidata.aliquota);
    if (aliquota && aliquota.tributo === TRIBUTO.IS) {
      return {
        valor: aliquota.valor === null ? undefined : tabelas.decimal(aliquota.valor),
        unidade: tabelas.um("unidadesMedida", "id", aliquota.unidade)?.sigla,
      };
    }
  }
  return undefined;
}
