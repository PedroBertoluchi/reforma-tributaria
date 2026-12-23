import type { LinhaClassificacao } from "../nucleo/linhas.js";
import { normalizarSigla } from "../nucleo/siglas.js";
import { vigente, type TabelasDoMotor } from "../nucleo/tabelas.js";
import { NOME_DO_TRIBUTO } from "./situacoes.js";

export interface DocumentoFiscal {
  id: number;
  tipo: number;
  chave: string;
  permiteNcmZero: boolean;
}

export function lerDocumentoFiscal(
  tabelas: TabelasDoMotor,
  tpDoc: number | undefined,
  data: string,
): DocumentoFiscal | undefined {
  if (tpDoc === undefined) return undefined;
  const linha = tabelas.um("tiposDfe", "tipo", tpDoc, data);
  if (!linha) throw tabelas.erro("TipoDfeNaoEncontrado", tpDoc, data);
  if (!linha.possuiTratamento) throw tabelas.erro("TipoDfeNaoTratado", linha.tipo, linha.sigla);
  const { id, tipo, sigla, permiteNcmZero } = linha;
  return { id, tipo, chave: normalizarSigla(sigla), permiteNcmZero };
}

export function validarVinculoDoDocumento(
  tabelas: TabelasDoMotor,
  documento: DocumentoFiscal | undefined,
  classificacao: LinhaClassificacao,
  data: string,
): void {
  if (!documento) return;
  const vinculado = tabelas
    .por("tiposDfeClassificacoes", "classificacao", classificacao.id)
    .some((vinculo) => vinculo.tipoDfe === documento.id && vigente(vinculo, data));
  if (vinculado) return;
  const { codigo } = classificacao;
  throw tabelas.erro("ClassificacaoTributariaNaoVinculadaTipoDfe", codigo, documento.tipo, NOME_DO_TRIBUTO.cibs);
}
