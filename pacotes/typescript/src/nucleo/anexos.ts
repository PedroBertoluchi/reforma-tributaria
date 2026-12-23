import type { LinhaAnexo } from "./linhas.js";
import { vigente, type TabelasDoMotor } from "./tabelas.js";

/** Nomenclatura do código do item: NCM para bens, NBS para serviços. */
export type Nomenclatura = "ncm" | "nbs";

const TABELAS_DE_ANEXO = {
  ncm: { anexos: "ncmAplicavel", excecoes: "excecoesNcmAplicavel" },
  nbs: { anexos: "nbsAplicavel", excecoes: "excecoesNbsAplicavel" },
} as const;

const anexosDe = (tabelas: TabelasDoMotor, tipo: Nomenclatura, idClassificacao: number): LinhaAnexo[] =>
  tabelas.por(TABELAS_DE_ANEXO[tipo].anexos, "classificacao", idClassificacao);

export const prefixosDe = (codigo: string): string[] =>
  Array.from({ length: codigo.length }, (_, corte) => codigo.slice(0, codigo.length - corte));

export const anexosDoCodigo = (tabelas: TabelasDoMotor, tipo: Nomenclatura, prefixo: string): LinhaAnexo[] =>
  tabelas.por(TABELAS_DE_ANEXO[tipo].anexos, tipo, prefixo);

export function temAnexo(tabelas: TabelasDoMotor, tipo: Nomenclatura, idClassificacao: number, data: string): boolean {
  return anexosDe(tabelas, tipo, idClassificacao).some((anexo) => vigente(anexo, data));
}

export function aceitaCodigo(
  tabelas: TabelasDoMotor,
  tipo: Nomenclatura,
  codigo: string,
  idClassificacao: number,
  data: string,
): boolean {
  if (!temAnexo(tabelas, tipo, idClassificacao, data)) return true;
  const casados = anexosDe(tabelas, tipo, idClassificacao).filter((anexo) => codigo.startsWith(anexo[tipo]!));
  const vigentes = casados.filter((anexo) => vigente(anexo, data));
  const excecoesDe = (anexo: LinhaAnexo) => tabelas.por(TABELAS_DE_ANEXO[tipo].excecoes, "vinculo", anexo.id);
  const excetuado = casados.some((anexo) =>
    excecoesDe(anexo).some((excecao) => codigo.startsWith(excecao[tipo]!) && vigente(excecao, data)),
  );
  const livre = vigentes.some((anexo) => {
    const excecoes = excecoesDe(anexo);
    return excecoes.length === 0 || excecoes.some((excecao) => !vigente(excecao, data));
  });
  return vigentes.length > 0 && (!excetuado || livre);
}
