import type { TabelasDoMotor } from "../nucleo/tabelas.js";
import type { ErroDeItem } from "../tipos.js";
import { lerAliquotasDoContribuinte, type AliquotasDoContribuinte, type FatosDaOperacao } from "./aliquotas.js";
import { recente, type Catalogo } from "./catalogo.js";
import type { Compra } from "./conta.js";
import type { Operacao } from "./entrada.js";
import { VOCABULARIO, type VocabularioRegime } from "./linhas.js";
import type { LinhaDocumentoDeCalculo, LinhaEnquadramento, LinhaRegime } from "./linhas.js";
import { aparado, cru, numero } from "./texto.js";
import { descreverRegime, ValidacaoDaOperacao } from "./validacao.js";
import type { DocumentoInformado, RegimeInformado } from "./validacao.js";

export interface ContextoDoSimples {
  tabelas: TabelasDoMotor;
  catalogo: Catalogo;
  data: string;
  tpDoc: number;
  regime: LinhaRegime;
  compra: Compra | undefined;
  vocabulario: VocabularioRegime | undefined;
  admiteSeletivo: boolean;
  casas: number | undefined;
  sigla: string;
  ncmZero: boolean;
}

export type Fonte =
  | { tipo: "informadas" }
  | { tipo: "linha"; doContribuinte: AliquotasDoContribuinte; fatos: FatosDaOperacao }
  | { tipo: "nenhuma" };

export interface Preparo {
  contexto: ContextoDoSimples;
  fonte: Fonte;
  avisos: string[];
}

interface FonteLida {
  fonte: Fonte;
  avisos: string[];
}

interface Enquadrado {
  operacao: Operacao;
  regime: LinhaRegime;
  informado: RegimeInformado;
  vocabulario: VocabularioRegime;
}

type DaOperacao = "tabelas" | "catalogo" | "data" | "regime" | "compra";
type DoVocabulario = "vocabulario" | "admiteSeletivo" | "casas";

function regimeDeApuracao(
  catalogo: Catalogo,
  vocabulario: VocabularioRegime,
  informado: RegimeInformado,
  data: string,
): LinhaRegime | undefined {
  const corresponde = (linha: LinhaEnquadramento): boolean =>
    linha.vocabularioRegime === vocabulario &&
    linha.crt === (informado.crt ?? null) &&
    linha.tpregimeibscbs === (informado.tpRegime ?? null) &&
    linha.opsimpnac === (informado.opSimpNac ?? null) &&
    linha.regapibscbssn === (informado.regApIbsCbs ?? null);
  const apuracaoDe = (linha: LinhaEnquadramento): LinhaRegime | undefined =>
    catalogo.vigentes("regimesApuracao", data).find((regime) => regime.id === linha.rasnId);
  const enquadramentos = catalogo.vigentes("enquadramentosRegime", data);
  const enquadramento = recente(enquadramentos.filter((linha) => corresponde(linha) && apuracaoDe(linha)));
  return enquadramento && apuracaoDe(enquadramento);
}

function lerTipoDoDocumento(tabelas: TabelasDoMotor, documento: LinhaDocumentoDeCalculo, data: string) {
  const { sigla, permiteNcmZero } = tabelas.um("tiposDfe", "id", documento.tpdfId, data)!;
  return { sigla, ncmZero: permiteNcmZero === true };
}

function montarContexto(
  daOperacao: Pick<ContextoDoSimples, DaOperacao>,
  { tpDoc, calculo }: DocumentoInformado,
  doVocabulario: Pick<ContextoDoSimples, DoVocabulario>,
): ContextoDoSimples {
  const doDocumento = lerTipoDoDocumento(daOperacao.tabelas, calculo, daOperacao.data);
  return { ...daOperacao, ...doVocabulario, tpDoc, ...doDocumento };
}

export function prepararAssistido(
  tabelas: TabelasDoMotor,
  catalogo: Catalogo,
  operacao: Operacao,
): Preparo | ErroDeItem[] {
  const validacao = new ValidacaoDaOperacao(catalogo);
  validacao.identificacao(operacao);
  const data = validacao.data(operacao);
  const documento = validacao.documento(tabelas, operacao, data);
  validacao.regimeAssistido(operacao);
  validacao.ente(operacao);
  validacao.itens(operacao);
  const crt = numero(operacao.crt);
  if (data === undefined || !documento || crt === undefined || validacao.erros.length) return validacao.erros;
  const tpRegime = crt === 3 ? 2 : undefined;
  const informado: RegimeInformado = { crt, tpRegime, opSimpNac: undefined, regApIbsCbs: undefined };
  const regime = regimeDeApuracao(catalogo, VOCABULARIO.CRT, informado, data);
  if (!regime) {
    const detalhe =
      "Não há parametrização de regime de apuração do Simples Nacional vigente para " +
      `CRT=${cru(operacao.crt)} e tpRegimeIBSCBS=${cru(operacao.tpRegime)} na data '${data}'.`;
    validacao.incluir("VSN-026", "CRT", detalhe);
    return validacao.erros;
  }
  const transicao = validacao.compra(operacao, data);
  if (!transicao) return validacao.erros;
  const daOperacao = { tabelas, catalogo, data, regime, compra: transicao.compra };
  const doVocabulario = { vocabulario: undefined, admiteSeletivo: true, casas: undefined };
  const contexto = montarContexto(daOperacao, documento, doVocabulario);
  return { contexto, fonte: { tipo: "informadas" }, avisos: [] };
}

function validarDocumentoNaoAssistido(
  validacao: ValidacaoDaOperacao,
  operacao: Operacao,
  { vocabularioRegime, maximoItens }: LinhaDocumentoDeCalculo,
): void {
  if (vocabularioRegime === VOCABULARIO.NFSE) {
    validacao.proibido(operacao.crt, "CRT", "NFS-e");
    validacao.proibido(operacao.tpRegime, "tpRegimeIBSCBS", "NFS-e");
    validacao.regimeNfse(operacao);
  } else {
    validacao.proibido(operacao.opSimpNac, "opSimpNac", "documento com CRT");
    validacao.proibido(operacao.regApIbsCbs, "regApIBSCBSSN", "documento com CRT");
    validacao.proibido(operacao.regApTrib, "regApTribSN", "documento com CRT");
    validacao.regimeCrt(operacao);
  }
  const quantidade = operacao.itens?.length ?? 0;
  const maximo = maximoItens ?? Infinity;
  if (quantidade <= maximo) return;
  const admite = maximo === 1 ? "exatamente 1 item" : `no máximo ${maximo} itens`;
  const detalhe = `O documento ${aparado(cru(operacao.tpDoc))} admite ${admite}, recebidos ${quantidade}.`;
  validacao.incluir("VSN-034", "itens", detalhe);
}

function fatosDaOperacao({ crt, regApIbsCbs }: RegimeInformado, regApTrib: number | undefined): FatosDaOperacao {
  const fatos: FatosDaOperacao = new Map();
  if (crt !== undefined) fatos.set("CRT", crt);
  if (regApIbsCbs !== undefined) fatos.set("regApIBSCBSSN", regApIbsCbs);
  if (regApTrib !== undefined) fatos.set("regApTribSN", regApTrib);
  return fatos;
}

function lerDoContribuinte(
  validacao: ValidacaoDaOperacao,
  catalogo: Catalogo,
  { operacao, regime, informado, vocabulario }: Enquadrado,
): FonteLida | ErroDeItem[] {
  if (!operacao.efetivas) {
    const detalhe =
      "A linha de alíquotas efetivas do contribuinte (aliquotasEfetivas) é obrigatória no cálculo não " +
      "assistido quando o regime calcula tributos.";
    validacao.incluir("VSN-039", "aliquotasEfetivas", detalhe);
    return validacao.erros;
  }
  const doContribuinte = lerAliquotasDoContribuinte(catalogo, operacao.efetivas);
  if (Array.isArray(doContribuinte)) return doContribuinte;
  const avisos: string[] = [];
  if ((regime.inGeraIbs === true) === doContribuinte.impedimento) {
    avisos.push(
      `Regime de apuração ${regime.cd} (${descreverRegime(informado, vocabulario)}) diverge do indicador de ` +
        `impedimento por sublimite da linha de alíquotas (${doContribuinte.impedimento})`,
    );
  }
  const fatos = fatosDaOperacao(informado, numero(operacao.regApTrib));
  return { fonte: { tipo: "linha", doContribuinte, fatos }, avisos };
}

function lerFonte(
  validacao: ValidacaoDaOperacao,
  catalogo: Catalogo,
  enquadrado: Enquadrado,
): FonteLida | ErroDeItem[] {
  const { operacao, regime, informado } = enquadrado;
  const semTributos: FonteLida = { fonte: { tipo: "nenhuma" }, avisos: [] };
  const calcula = regime.inCalculaTributos === true;
  const lida = calcula ? lerDoContribuinte(validacao, catalogo, enquadrado) : semTributos;
  if (Array.isArray(lida)) return lida;
  if (informado.regApIbsCbs === 2 && numero(operacao.regApTrib) === 1) {
    lida.avisos.push(
      "regApIBSCBSSN 2 (excesso de sublimite) com regApTribSN 1: incoerente \u2014 quem excede o sublimite " +
        "tem o ISS fora do Simples Nacional",
    );
  }
  return lida;
}

export function prepararNaoAssistido(
  tabelas: TabelasDoMotor,
  catalogo: Catalogo,
  operacao: Operacao,
): Preparo | ErroDeItem[] {
  const validacao = new ValidacaoDaOperacao(catalogo);
  validacao.identificacao(operacao);
  const data = validacao.data(operacao);
  validacao.ente(operacao);
  validacao.itens(operacao);
  const documento = validacao.documento(tabelas, operacao, data);
  if (documento) validarDocumentoNaoAssistido(validacao, operacao, documento.calculo);
  if (data === undefined || !documento || validacao.erros.length) return validacao.erros;
  const { vocabularioRegime: vocabulario, inAdmiteIs, casasAliquotaCalculo } = documento.calculo;
  const informado: RegimeInformado = {
    crt: numero(operacao.crt),
    tpRegime: numero(operacao.tpRegime),
    opSimpNac: numero(operacao.opSimpNac),
    regApIbsCbs: numero(operacao.regApIbsCbs),
  };
  const regime = regimeDeApuracao(catalogo, vocabulario, informado, data);
  if (!regime) {
    validacao.foraDoEscopo(vocabulario, informado, data);
    return validacao.erros;
  }
  const transicao = validacao.compra(operacao, data);
  if (!transicao) return validacao.erros;
  const lida = lerFonte(validacao, catalogo, { operacao, regime, informado, vocabulario });
  if (Array.isArray(lida)) return lida;
  const daOperacao = { tabelas, catalogo, data, regime, compra: transicao.compra };
  const casas = casasAliquotaCalculo ?? undefined;
  const doVocabulario = { vocabulario, admiteSeletivo: inAdmiteIs === true, casas };
  return { contexto: montarContexto(daOperacao, documento, doVocabulario), ...lida };
}
