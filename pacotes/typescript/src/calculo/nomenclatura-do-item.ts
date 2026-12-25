import { aceitaCodigo, temAnexo, type Nomenclatura } from "../nucleo/anexos.js";
import { aparado } from "../nucleo/entrada.js";
import type { LinhaClassificacao } from "../nucleo/linhas.js";
import { ehNotaDeMercadoria, ehNotaDeServico, normalizarSigla, SIGLAS_DE_DOCUMENTO } from "../nucleo/siglas.js";
import { vigente, type TabelasDoMotor } from "../nucleo/tabelas.js";
import type { DocumentoFiscal } from "./documento-fiscal.js";
import { NOME_DO_TRIBUTO } from "./situacoes.js";

const NOMENCLATURAS = {
  ncm: { tamanho: 8, incompleto: "NcmCompletoNaoInformado", naoVinculada: "NcmNaoVinculada" },
  nbs: { tamanho: 9, incompleto: "NbsCompletoNaoInformado", naoVinculada: "NbsNaoVinculada" },
} as const;

const EXIGE_NCM_NA_NFE_E_NBS_NA_NFSE = new Set(["200038", "515001"]);

export interface CodigosDoItem {
  ncm?: string;
  nbs?: string;
}

type NomenclaturaExigida = "NCM" | "NBS" | "MISTO" | "SEM";

export const branco = (codigo: string | undefined): boolean => codigo === undefined || aparado(codigo) === "";

const temTamanho = (tipo: Nomenclatura, codigo: string | undefined): codigo is string =>
  codigo?.length === NOMENCLATURAS[tipo].tamanho;

export const codigoCompleto = (tipo: Nomenclatura, codigo: string | undefined): codigo is string =>
  !branco(codigo) && temTamanho(tipo, codigo);

function criticarAnexo(
  tabelas: TabelasDoMotor,
  tipo: Nomenclatura,
  codigo: string,
  classificacao: LinhaClassificacao,
  data: string,
): void {
  if (aceitaCodigo(tabelas, tipo, codigo, classificacao.id, data)) return;
  const { naoVinculada } = NOMENCLATURAS[tipo];
  throw tabelas.erro(naoVinculada, codigo, classificacao.codigo, NOME_DO_TRIBUTO.cibs);
}

export function validarAplicavel(
  tabelas: TabelasDoMotor,
  tipo: Nomenclatura,
  codigo: string | undefined,
  classificacao: LinhaClassificacao,
  data: string,
): void {
  if (temTamanho(tipo, codigo)) criticarAnexo(tabelas, tipo, codigo, classificacao, data);
  else if (temAnexo(tabelas, tipo, classificacao.id, data)) throw tabelas.erro(NOMENCLATURAS[tipo].incompleto);
}

function exigirCodigo(
  tabelas: TabelasDoMotor,
  tipo: Nomenclatura,
  codigo: string | undefined,
  classificacao: LinhaClassificacao,
  data: string,
): void {
  if (!temTamanho(tipo, codigo)) throw tabelas.erro(NOMENCLATURAS[tipo].incompleto);
  criticarAnexo(tabelas, tipo, codigo, classificacao, data);
}

function vinculadaAoDocumento(
  tabelas: TabelasDoMotor,
  documento: DocumentoFiscal,
  classificacao: LinhaClassificacao,
  data: string,
): boolean {
  const siglaDe = (tipoDfe: number) => normalizarSigla(tabelas.um("tiposDfe", "id", tipoDfe)!.sigla);
  return tabelas
    .por("tiposDfeClassificacoes", "classificacao", classificacao.id)
    .some((vinculo) => vigente(vinculo, data) && siglaDe(vinculo.tipoDfe) === documento.chave);
}

function nomenclaturaExigida(
  tabelas: TabelasDoMotor,
  documento: DocumentoFiscal,
  classificacao: LinhaClassificacao,
  data: string,
): NomenclaturaExigida {
  if (!vinculadaAoDocumento(tabelas, documento, classificacao, data)) return "SEM";
  const temNcm = temAnexo(tabelas, "ncm", classificacao.id, data);
  const temNbs = temAnexo(tabelas, "nbs", classificacao.id, data);
  const mercadoria = ehNotaDeMercadoria(documento.chave);
  const servico = ehNotaDeServico(documento.chave);
  if (EXIGE_NCM_NA_NFE_E_NBS_NA_NFSE.has(classificacao.codigo)) {
    if (mercadoria) return "NCM";
    return servico ? "NBS" : "SEM";
  }
  if (mercadoria) return temNcm ? "NCM" : "SEM";
  if (!servico) return "SEM";
  if (temNcm && temNbs) return "MISTO";
  if (temNcm) return "NCM";
  return temNbs ? "NBS" : "SEM";
}

export function validarNomenclatura(
  tabelas: TabelasDoMotor,
  documento: DocumentoFiscal,
  classificacao: LinhaClassificacao,
  { ncm, nbs }: CodigosDoItem,
  data: string,
): void {
  const sigla = SIGLAS_DE_DOCUMENTO[documento.chave];
  const incompativel = (nome: "NCM" | "NBS") =>
    tabelas.erro("NomenclaturaIncompativelTipoDfe", nome, classificacao.codigo, sigla);
  switch (nomenclaturaExigida(tabelas, documento, classificacao, data)) {
    case "NCM":
      if (!branco(nbs)) throw incompativel("NBS");
      return exigirCodigo(tabelas, "ncm", ncm, classificacao, data);
    case "NBS":
      if (!branco(ncm)) throw incompativel("NCM");
      return exigirCodigo(tabelas, "nbs", nbs, classificacao, data);
    case "MISTO":
      if (!branco(ncm)) return exigirCodigo(tabelas, "ncm", ncm, classificacao, data);
      if (!branco(nbs)) return exigirCodigo(tabelas, "nbs", nbs, classificacao, data);
      throw tabelas.erro("NomenclaturaObrigatoriaNaoInformada", classificacao.codigo, sigla);
    case "SEM":
      if (branco(ncm) && branco(nbs)) return;
      if (ehNotaDeServico(documento.chave)) {
        if (!branco(ncm)) throw incompativel("NCM");
      } else if (ehNotaDeMercadoria(documento.chave)) {
        if (!branco(nbs)) throw incompativel("NBS");
      } else if (!branco(ncm)) validarAplicavel(tabelas, "ncm", ncm, classificacao, data);
      else validarAplicavel(tabelas, "nbs", nbs, classificacao, data);
  }
}
