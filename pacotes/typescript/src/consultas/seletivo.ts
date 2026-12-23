import { COBRANCA, SELETIVO } from "../gerado/complementos.js";
import type { Vigencia } from "../nucleo/linhas.js";
import { vigente } from "../nucleo/tabelas.js";
import { digitosDoCodigo } from "./codigos.js";
import { exigirData } from "./datas.js";

/** Norma de onde saiu um complemento. */
export interface FonteDoComplemento {
  titulo: string;
  data: string;
  url: string;
  trecho?: string;
}

/** Início da cobrança do Imposto Seletivo e o estado dessa data. */
export interface Cobranca {
  inicio: string;
  situacao: "provisoria" | "confirmada";
  texto: string;
  antes: string;
  fonte: FonteDoComplemento;
}

/** Alíquota do Imposto Seletivo que vale sob uma condição. */
export interface VarianteDoSeletivo {
  condicao: string;
  adValorem: string;
  adRem: string | null;
  unidade?: string | null;
  conta: string;
  fim?: string;
}

/** Alíquota do Imposto Seletivo de um NCM ou NBS, com as variantes e a fonte. */
export interface AliquotaDoSeletivo {
  adValorem: string;
  adRem: string | null;
  unidade: string | null;
  variantes: VarianteDoSeletivo[];
  condicao: string | null;
  fonte: FonteDoComplemento;
}

/** Item sujeito ao Imposto Seletivo sem percentual fixado. */
export interface SemPercentualFixo {
  origem: "semPercentualFixo";
  texto: string;
  fonte: FonteDoComplemento;
}

interface LinhaComExcecoes extends Vigencia {
  excecoes: string[];
  fonte: FonteDoComplemento;
}

interface LinhaDoSeletivo extends LinhaComExcecoes {
  ncm?: string;
  nbs?: string;
  adValorem: string;
  adRem: string | null;
  unidade: string | null;
  condicao?: string;
  variantes?: VarianteDoSeletivo[];
}

interface LinhaSemPercentual extends LinhaComExcecoes {
  ncm: string[];
  texto: string;
}

interface Dados {
  linhas: LinhaDoSeletivo[];
  semPercentualFixo: LinhaSemPercentual[];
}

interface Candidata<L> {
  prefixo: string;
  linha: L;
}

interface Consulta {
  codigo: string;
  data: string;
}

let dados: Dados | undefined;

/** Início da cobrança, se ainda é provisório, e a fonte. */
export const cobranca = (): Cobranca => JSON.parse(COBRANCA) as Cobranca;

const seAplica = ({ prefixo, linha }: Candidata<LinhaComExcecoes>, { codigo, data }: Consulta): boolean =>
  codigo.startsWith(prefixo) && vigente(linha, data) && !linha.excecoes.some((excecao) => codigo.startsWith(excecao));

function doPrefixoMaisLongo<L extends LinhaComExcecoes>(
  candidatas: Candidata<L>[],
  consulta: Consulta,
): Candidata<L> | undefined {
  let achada: Candidata<L> | undefined;
  for (const candidata of candidatas) {
    if (candidata.prefixo.length <= (achada?.prefixo.length ?? 0)) continue;
    if (seAplica(candidata, consulta)) achada = candidata;
  }
  return achada;
}

function achadoPorNcmOuNbs(linhas: LinhaDoSeletivo[], consulta: Consulta) {
  const nomenclatura = consulta.codigo.length === 9 ? "nbs" : "ncm";
  const candidatas = linhas.flatMap((linha) => {
    const prefixo = linha[nomenclatura];
    return prefixo === undefined ? [] : [{ prefixo, linha }];
  });
  return doPrefixoMaisLongo(candidatas, consulta);
}

function achadoSemPercentualFixo(linhas: LinhaSemPercentual[], consulta: Consulta) {
  if (consulta.codigo.length === 9) return undefined;
  const candidatas = linhas.flatMap((linha) => linha.ncm.map((prefixo) => ({ prefixo, linha })));
  return doPrefixoMaisLongo(candidatas, consulta);
}

function aliquotaDaLinha(linha: LinhaDoSeletivo, data: string): AliquotaDoSeletivo {
  return {
    adValorem: linha.adValorem,
    adRem: linha.adRem,
    unidade: linha.unidade,
    variantes: (linha.variantes ?? [])
      .filter((variante) => variante.fim === undefined || data <= variante.fim)
      .map((variante) => ({ ...variante })),
    condicao: linha.condicao ?? null,
    fonte: { ...linha.fonte },
  };
}

/**
 * Alíquota do Imposto Seletivo do NCM ou NBS; `null` quando não há Seletivo na data ou quando o código
 * não tem de 2 a 9 dígitos, sem contar pontos e espaços.
 * @param data AAAA-MM-DD.
 * @throws {ErroDeCalculo} Data inválida.
 */
export function aliquotaDoSeletivo(codigo: string, data: string): AliquotaDoSeletivo | SemPercentualFixo | null {
  exigirData(data);
  const digitos = digitosDoCodigo(codigo);
  if (digitos === undefined) return null;
  const { linhas, semPercentualFixo } = (dados ??= JSON.parse(SELETIVO) as Dados);
  const consulta = { codigo: digitos, data };
  const comPercentual = achadoPorNcmOuNbs(linhas, consulta);
  const semPercentual = achadoSemPercentualFixo(semPercentualFixo, consulta);
  if (semPercentual && semPercentual.prefixo.length > (comPercentual?.prefixo.length ?? 0)) {
    const { texto, fonte } = semPercentual.linha;
    return { origem: "semPercentualFixo", texto, fonte: { ...fonte } };
  }
  return comPercentual ? aliquotaDaLinha(comPercentual.linha, data) : null;
}
