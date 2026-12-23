import { aceitaCodigo, temAnexo, type Nomenclatura } from "../nucleo/anexos.js";
import type { LinhaClassificacao } from "../nucleo/linhas.js";
import { ehNotaDeMercadoria, ehNotaDeServico, normalizarSigla, SIGLAS_DE_DOCUMENTO } from "../nucleo/siglas.js";
import { vigente, type TabelasDoMotor } from "../nucleo/tabelas.js";

export interface Falha {
  codigo: string;
  campo: string | undefined;
  mensagem: string;
}

export interface CodigosDoItem {
  ncm: string | undefined;
  nbs: string | undefined;
}

export interface PedidoPorClassificacao extends CodigosDoItem {
  sigla: string;
  classificacao: LinhaClassificacao;
  data: string;
}

interface Confronto extends CodigosDoItem {
  tabelas: TabelasDoMotor;
  classificacao: LinhaClassificacao;
  data: string;
  documento: string;
  siglaOficial: string;
}

interface RegraDeNomenclatura {
  campo: Nomenclatura;
  nome: string;
  tamanho: number;
  incompleto: string;
  naoAplicavel: string;
  naoEncontrado: string;
}

const NCM: RegraDeNomenclatura = {
  campo: "ncm",
  nome: "NCM",
  tamanho: 8,
  incompleto: "VSN-042",
  naoAplicavel: "VSN-047",
  naoEncontrado: "VSN-049",
};

const NBS: RegraDeNomenclatura = {
  campo: "nbs",
  nome: "NBS",
  tamanho: 9,
  incompleto: "VSN-043",
  naoAplicavel: "VSN-048",
  naoEncontrado: "VSN-050",
};

const EXIGE_NCM_NA_NFE_E_NBS_NA_NFSE = "200038";

const falha = (codigo: string, campo: string | undefined, mensagem: string): Falha => ({ codigo, campo, mensagem });

const preenchido = (codigo: string | undefined): string | undefined => codigo || undefined;

export function criticarEstrutura(tabelas: TabelasDoMotor, codigos: CodigosDoItem, data: string): Falha | undefined {
  const ncm = preenchido(codigos.ncm);
  const nbs = preenchido(codigos.nbs);
  if (ncm && nbs) return falha("VSN-041", "ncm", "Não é permitido informar NCM e NBS simultaneamente para um item");
  const informados = [
    { codigo: ncm, regra: NCM },
    { codigo: nbs, regra: NBS },
  ];
  for (const { codigo, regra } of informados) {
    if (codigo && (codigo.length !== regra.tamanho || !/^\d+$/.test(codigo))) {
      const formato = `exclusivamente ${regra.tamanho} dígitos ASCII, sem espaços ou símbolos`;
      return falha("VSN-051", regra.campo, `O ${regra.nome} deve conter ${formato}.`);
    }
  }
  for (const { codigo, regra } of informados) {
    if (codigo && !tabelas.um(regra.campo, "codigo", codigo, data)) {
      const detalhe = `${regra.nome} de código ${codigo} não encontrada para a data ${data}`;
      return falha(regra.naoEncontrado, regra.campo, detalhe);
    }
  }
  return undefined;
}

const temAnexoDe = ({ tabelas, classificacao, data }: Confronto, { campo }: RegraDeNomenclatura): boolean =>
  temAnexo(tabelas, campo, classificacao.id, data);

const incompleto = ({ incompleto, campo, nome }: RegraDeNomenclatura): Falha =>
  falha(incompleto, campo, `${nome} completo não informado`);

function criticarVinculo(confronto: Confronto, regra: RegraDeNomenclatura, codigo: string): Falha | undefined {
  const { tabelas, classificacao, data } = confronto;
  if (aceitaCodigo(tabelas, regra.campo, codigo, classificacao.id, data)) return undefined;
  const detalhe =
    `${regra.nome} de código ${codigo} não vinculada à Classificação Tributária de código ` +
    `${classificacao.codigo} (CBS e IBS)`;
  return falha(regra.naoAplicavel, regra.campo, detalhe);
}

function exigirCompleto(confronto: Confronto, regra: RegraDeNomenclatura, codigo: string): Falha | undefined {
  return codigo.length !== regra.tamanho ? incompleto(regra) : criticarVinculo(confronto, regra, codigo);
}

function criticarOpcional(confronto: Confronto, regra: RegraDeNomenclatura, codigo: string): Falha | undefined {
  const inteiro = codigo.length === regra.tamanho;
  if (temAnexoDe(confronto, regra) && !inteiro) return incompleto(regra);
  return inteiro ? criticarVinculo(confronto, regra, codigo) : undefined;
}

function admitidaNoDocumento({ tabelas, classificacao, data, documento }: Confronto): boolean {
  const doDocumento = (idDoTipo: number): boolean =>
    tabelas.linhas("tiposDfe").some((tipo) => tipo.id === idDoTipo && normalizarSigla(tipo.sigla) === documento);
  return tabelas
    .por("tiposDfeClassificacoes", "classificacao", classificacao.id)
    .some((vinculo) => vigente(vinculo, data) && doDocumento(vinculo.tipoDfe));
}

function exigencias(confronto: Confronto): { ncm: boolean; nbs: boolean } {
  const { classificacao, documento } = confronto;
  const mercadoria = ehNotaDeMercadoria(documento);
  const servico = ehNotaDeServico(documento);
  if (!admitidaNoDocumento(confronto)) return { ncm: false, nbs: false };
  if (classificacao.codigo === EXIGE_NCM_NA_NFE_E_NBS_NA_NFSE) return { ncm: mercadoria, nbs: servico };
  if (servico) return { ncm: temAnexoDe(confronto, NCM), nbs: temAnexoDe(confronto, NBS) };
  return { ncm: mercadoria && temAnexoDe(confronto, NCM), nbs: false };
}

function campoInformado({ ncm, nbs }: CodigosDoItem): Nomenclatura | undefined {
  if (ncm) return "ncm";
  return nbs ? "nbs" : undefined;
}

function naoPermitida(confronto: Confronto, nome: string): Falha {
  const detalhe =
    `${nome} não permitida para a Classificação Tributária de código ${confronto.classificacao.codigo} ` +
    `no tipo de documento ${confronto.siglaOficial}`;
  return falha("VSN-045", campoInformado(confronto), detalhe);
}

function exigirUmDosDois(confronto: Confronto): Falha | undefined {
  const { ncm, nbs, classificacao, siglaOficial } = confronto;
  if (ncm) return exigirCompleto(confronto, NCM, ncm);
  if (nbs) return exigirCompleto(confronto, NBS, nbs);
  const detalhe =
    `A Classificação Tributária de código ${classificacao.codigo} exige NCM ou NBS completo ` +
    `para o tipo de documento ${siglaOficial}`;
  return falha("VSN-044", undefined, detalhe);
}

function exigirSomente(
  confronto: Confronto,
  exigida: RegraDeNomenclatura,
  vedada: RegraDeNomenclatura,
): Falha | undefined {
  if (confronto[vedada.campo]) return naoPermitida(confronto, vedada.nome);
  return exigirCompleto(confronto, exigida, confronto[exigida.campo] ?? "");
}

function criticarSemExigencia(confronto: Confronto): Falha | undefined {
  const { ncm, nbs, documento } = confronto;
  if (!ncm && !nbs) return undefined;
  const mercadoria = ehNotaDeMercadoria(documento);
  const servico = ehNotaDeServico(documento);
  if (ncm && servico) return naoPermitida(confronto, NCM.nome);
  if (nbs && mercadoria) return naoPermitida(confronto, NBS.nome);
  if (mercadoria || servico) return undefined;
  return ncm ? criticarOpcional(confronto, NCM, ncm) : criticarOpcional(confronto, NBS, nbs!);
}

export function porClassificacao(tabelas: TabelasDoMotor, pedido: PedidoPorClassificacao): Falha | undefined {
  const { sigla, classificacao, data } = pedido;
  const documento = normalizarSigla(sigla);
  const confronto: Confronto = {
    tabelas,
    classificacao,
    data,
    documento,
    siglaOficial: SIGLAS_DE_DOCUMENTO[documento] ?? sigla,
    ncm: preenchido(pedido.ncm),
    nbs: preenchido(pedido.nbs),
  };
  const exigidas = exigencias(confronto);
  if (exigidas.ncm && exigidas.nbs) return exigirUmDosDois(confronto);
  if (exigidas.ncm) return exigirSomente(confronto, NCM, NBS);
  if (exigidas.nbs) return exigirSomente(confronto, NBS, NCM);
  return criticarSemExigencia(confronto);
}
