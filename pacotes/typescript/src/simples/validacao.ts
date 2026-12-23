import { Decimal } from "../nucleo/decimal.js";
import { dataValida } from "../nucleo/calendario.js";
import { vigente, type TabelasDoMotor } from "../nucleo/tabelas.js";
import type { ErroDeItem } from "../tipos.js";
import { recente, tiposDfeVigentes, type Catalogo } from "./catalogo.js";
import type { Compra } from "./conta.js";
import type { Operacao } from "./entrada.js";
import { VOCABULARIO, type LinhaDocumentoDeCalculo, type VocabularioRegime } from "./linhas.js";
import { aparado, cru, informado, inteiro, numero, ouNulo } from "./texto.js";

export interface RegimeInformado {
  crt: number | undefined;
  tpRegime: number | undefined;
  opSimpNac: number | undefined;
  regApIbsCbs: number | undefined;
}

export interface DocumentoInformado {
  tpDoc: number;
  calculo: LinhaDocumentoDeCalculo;
}

interface IndicadorDaNfse {
  campo: string;
  valorDe: (operacao: Operacao) => string | undefined;
  codigo: string;
  regra: string;
  notaDoNaoOptante: string;
}

const INDICADORES_DA_NFSE: IndicadorDaNfse[] = [
  {
    campo: "regApIBSCBSSN",
    valorDe: (operacao) => operacao.regApIbsCbs,
    codigo: "VSN-031",
    regra: "regra 313 da NFS-e",
    notaDoNaoOptante: "",
  },
  {
    campo: "regApTribSN",
    valorDe: (operacao) => operacao.regApTrib,
    codigo: "VSN-032",
    regra: "regra E0166 da NFS-e, estendida pela NT 009",
    notaDoNaoOptante: " (regra E0162 da NFS-e)",
  },
];

const MEI_FORA_DO_ESCOPO = "MEI (CRT=4) está fora do Evento de Tributação do Simples Nacional.";
const REGIME_NORMAL_PURO = "CRT=3 sem tpRegimeIBSCBS=2 (regime normal puro) não é Simples Nacional.";

export function descreverRegime(regime: RegimeInformado, vocabulario: VocabularioRegime): string {
  const { crt, tpRegime, opSimpNac, regApIbsCbs } = regime;
  if (vocabulario === VOCABULARIO.NFSE) {
    return `opSimpNac=${ouNulo(opSimpNac)}, regApIBSCBSSN=${ouNulo(regApIbsCbs)}`;
  }
  return tpRegime === undefined ? `CRT=${ouNulo(crt)}` : `CRT=${ouNulo(crt)}, tpRegimeIBSCBS=${tpRegime}`;
}

function documentoDeCalculo(
  tabelas: TabelasDoMotor,
  catalogo: Catalogo,
  tpDoc: number,
  data: string,
): LinhaDocumentoDeCalculo | undefined {
  const tipos = tiposDfeVigentes(tabelas, tpDoc, data);
  const documentos = catalogo.vigentes("tiposDfeCalculo", data);
  return recente(documentos.filter((documento) => tipos.some((tipo) => tipo.id === documento.tpdfId)));
}

function motivoForaDaNfse({ opSimpNac, regApIbsCbs }: RegimeInformado, data: string): string {
  if (opSimpNac === 1) return "prestador não optante pelo Simples Nacional (opSimpNac=1).";
  if (opSimpNac === 2) return "MEI (opSimpNac=2) está fora do cálculo do IBS e da CBS pelo Simples Nacional.";
  return (
    `não há enquadramento vigente na data '${data}' para opSimpNac=${ouNulo(opSimpNac)} ` +
    `e regApIBSCBSSN=${ouNulo(regApIbsCbs)}.`
  );
}

function motivoForaDoCrt(regime: RegimeInformado, vocabulario: VocabularioRegime, data: string): string {
  if (regime.crt === 4) return MEI_FORA_DO_ESCOPO;
  if (regime.crt === 3 && regime.tpRegime === undefined) return REGIME_NORMAL_PURO;
  return `não há enquadramento vigente na data '${data}' para ${descreverRegime(regime, vocabulario)}.`;
}

export class ValidacaoDaOperacao {
  readonly erros: ErroDeItem[] = [];

  constructor(private readonly catalogo: Catalogo) {}

  incluir(codigo: string, campo: string, detalhe: string): void {
    this.erros.push(this.catalogo.global(codigo, campo, detalhe));
  }

  identificacao(operacao: Operacao): void {
    if (informado(operacao.id) === undefined) {
      this.incluir("VSN-013", "id", "O identificador da operação (id) é obrigatório.");
    }
    if (informado(operacao.versao) === undefined) {
      this.incluir("VSN-013", "versao", "A versão do payload (versao) é obrigatória.");
    }
  }

  data(operacao: Operacao): string | undefined {
    const texto = informado(operacao.data);
    if (texto === undefined) {
      this.incluir("VSN-012", "data", "A data do fato gerador é obrigatória.");
      return undefined;
    }
    const data = aparado(texto);
    if (dataValida(data)) return data;
    this.incluir("VSN-012", "data", `Data inválida, recebido: '${cru(operacao.data)}' (esperado YYYY-MM-DD).`);
    return undefined;
  }

  ente(operacao: Operacao): void {
    const texto = informado(operacao.tpEnteGov);
    if (texto === undefined) return;
    const ente = inteiro(texto);
    if (ente !== undefined && ente >= 1 && ente <= 4) return;
    const detalhe = `Tipo de ente governamental inválido, recebido: '${texto}' (esperado 1, 2, 3 ou 4).`;
    this.incluir("VSN-024", "tpEnteGov", detalhe);
  }

  itens(operacao: Operacao): void {
    if (!operacao.itens?.length) {
      this.incluir("VSN-011", "itens", "A lista de itens é obrigatória e não pode estar vazia.");
    }
  }

  documento(tabelas: TabelasDoMotor, operacao: Operacao, data: string | undefined): DocumentoInformado | undefined {
    const texto = informado(operacao.tpDoc);
    if (texto === undefined) {
      this.incluir("VSN-014", "tpDoc", "O tipo de documento fiscal (tpDoc) é obrigatório e não foi informado.");
      return undefined;
    }
    const tpDoc = inteiro(texto);
    if (tpDoc === undefined) {
      this.naoSuportado(operacao);
      return undefined;
    }
    if (data === undefined || this.semTratamento(tabelas, tpDoc, data)) return undefined;
    const calculo = documentoDeCalculo(tabelas, this.catalogo, tpDoc, data);
    if (!calculo) this.naoSuportado(operacao);
    return calculo && { tpDoc, calculo };
  }

  regimeAssistido(operacao: Operacao): void {
    const crt = this.crt(operacao);
    if (crt === undefined) return;
    const lido = this.tpRegime(operacao);
    if (!lido) return;
    const { tipo } = lido;
    if (tipo !== undefined) this.conferirCombinacao(crt, tipo, "regra C21a-30");
    if (crt === 4) this.escopo("CRT", MEI_FORA_DO_ESCOPO);
    if (tipo === 1) {
      const motivo =
        "optante pelo regime regular do IBS/CBS (tpRegimeIBSCBS=1) tem a tributação calculada pelo regime " +
        "regular, não por este endpoint.";
      this.escopo("tpRegimeIBSCBS", motivo);
    }
    if (crt === 3 && tipo === undefined) this.escopo("CRT", REGIME_NORMAL_PURO);
  }

  regimeCrt(operacao: Operacao): void {
    const crt = this.crt(operacao);
    if (crt === undefined) return;
    const tipo = this.tpRegime(operacao)?.tipo;
    if (tipo === undefined) return;
    this.conferirCombinacao(crt, tipo, tipo === 2 ? "regras C21a-10 e C21a-30" : "regra C21a-30");
  }

  regimeNfse(operacao: Operacao): void {
    const situacao = numero(operacao.opSimpNac);
    if (situacao === undefined || situacao < 1 || situacao > 4) {
      const detalhe =
        "A situação perante o Simples Nacional (opSimpNac) é obrigatória na NFS-e e deve ser 1, 2, 3 ou 4, " +
        `recebido: '${cru(operacao.opSimpNac)}'.`;
      this.incluir("VSN-030", "opSimpNac", detalhe);
      return;
    }
    for (const indicador of INDICADORES_DA_NFSE) this.conferirIndicador(indicador, operacao, situacao);
  }

  proibido(valor: string | undefined, campo: string, documento: string): void {
    const texto = informado(valor);
    if (texto === undefined) return;
    const detalhe = `O campo ${campo} não pertence ao vocabulário de regime do ${documento}, recebido: '${texto}'.`;
    this.incluir("VSN-033", campo, detalhe);
  }

  foraDoEscopo(vocabulario: VocabularioRegime, regime: RegimeInformado, data: string): void {
    if (vocabulario === VOCABULARIO.NFSE) this.escopo("opSimpNac", motivoForaDaNfse(regime, data));
    else this.escopo("CRT", motivoForaDoCrt(regime, vocabulario, data));
  }

  compra(operacao: Operacao, data: string): { compra: Compra | undefined } | undefined {
    const ente = numero(operacao.tpEnteGov);
    if (ente === undefined) return { compra: undefined };
    if (ente === 1) return { compra: { ente, fator: Decimal.ZERO } };
    const fator = recente(this.catalogo.vigentes("transicoesAliquotaCompraGov", data))?.fator;
    if (fator) return { compra: { ente, fator: Decimal.de(fator) } };
    const detalhe = `Não há parametrização de transição de compra governamental vigente para a data '${data}'.`;
    this.incluir("VSN-025", "tpEnteGov", detalhe);
    return undefined;
  }

  private conferirIndicador(indicador: IndicadorDaNfse, operacao: Operacao, situacao: number): void {
    const { campo, codigo, regra, notaDoNaoOptante } = indicador;
    const optante = situacao === 3 || situacao === 4;
    const texto = informado(indicador.valorDe(operacao));
    if (texto === undefined) {
      if (optante) this.incluir(codigo, campo, `O ${campo} é obrigatório com opSimpNac=${situacao} (${regra}).`);
      return;
    }
    const valor = inteiro(texto);
    if (valor === undefined || valor < 1 || valor > 3) {
      this.incluir(codigo, campo, `O ${campo} deve ser 1, 2 ou 3, recebido: '${texto}'.`);
    } else if (!optante) {
      const vedacao = `O ${campo} não pode ser informado com opSimpNac=${situacao} (não optante ou MEI)`;
      this.incluir(codigo, campo, `${vedacao}${notaDoNaoOptante}.`);
    }
  }

  private conferirCombinacao(crt: number, tipo: number, regraDoMei: string): void {
    if (crt === 4) {
      this.incompativel(`CRT=4 (MEI) não admite tpRegimeIBSCBS algum (${regraDoMei} da NT 2026.005).`);
    } else if (crt < 3 && tipo === 2) {
      this.incompativel(`CRT=${crt} não admite tpRegimeIBSCBS=2 (regra C21a-10 da NT 2026.005).`);
    } else if (crt === 3 && tipo === 1) {
      this.incompativel("CRT=3 não admite tpRegimeIBSCBS=1 (regra C21a-20 da NT 2026.005).");
    }
  }

  private naoSuportado(operacao: Operacao): void {
    const detalhe = "Tipo de documento não suportado pelo cálculo do Simples Nacional";
    this.incluir("VSN-015", "tpDoc", `${detalhe}, recebido: '${cru(operacao.tpDoc)}'.`);
  }

  private semTratamento(tabelas: TabelasDoMotor, tpDoc: number, data: string): boolean {
    const pendente = tabelas
      .por("tiposDfe", "tipo", tpDoc)
      .some((tipo) => tipo.possuiTratamento !== true && vigente(tipo, data));
    if (pendente) {
      const detalhe =
        `Tipo de documento fiscal (tpDoc) de código ${tpDoc} ainda não possui tratamento implementado ` +
        "no cálculo do Simples Nacional.";
      this.incluir("VSN-015", "tpDoc", detalhe);
    }
    return pendente;
  }

  private crt(operacao: Operacao): number | undefined {
    const crt = numero(operacao.crt);
    if (crt !== undefined && crt >= 1 && crt <= 4) return crt;
    const detalhe = "O Código de Regime Tributário (CRT) é obrigatório e deve ser 1, 2, 3 ou 4";
    this.incluir("VSN-016", "CRT", `${detalhe}, recebido: '${cru(operacao.crt)}'.`);
    return undefined;
  }

  private tpRegime(operacao: Operacao): { tipo: number | undefined } | undefined {
    const texto = informado(operacao.tpRegime);
    if (texto === undefined) return { tipo: undefined };
    const tipo = inteiro(texto);
    if (tipo === 1 || tipo === 2) return { tipo };
    const detalhe = `Tipo de regime de apuração do IBS/CBS inválido, recebido: '${texto}' (esperado 1 ou 2).`;
    this.incluir("VSN-017", "tpRegimeIBSCBS", detalhe);
    return undefined;
  }

  private incompativel(detalhe: string): void {
    this.incluir("VSN-018", "tpRegimeIBSCBS", detalhe);
  }

  private escopo(campo: string, motivo: string): void {
    this.incluir("VSN-019", campo, `Operação fora do escopo do cálculo do Simples Nacional: ${motivo}`);
  }
}
