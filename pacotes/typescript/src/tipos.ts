export type Valor = number | string;

export type NumeroExato = number | string | { readonly rawJSON: string };

export interface Componentes {
  vProd?: Valor;
  vFrete?: Valor;
  vSeg?: Valor;
  vOutro?: Valor;
  vII?: Valor;
  vIS?: Valor;
  vDesc?: Valor;
  vPIS?: Valor;
  vCOFINS?: Valor;
  vICMS?: Valor;
  vICMSUFDest?: Valor;
  vFCP?: Valor;
  vFCPUFDest?: Valor;
  vICMSMono?: Valor;
  vISSQN?: Valor;
}

export interface ItemOperacao {
  numero: number;
  ncm?: string;
  nbs?: string;
  cst: string;
  cClassTrib: string;
  baseCalculo?: Valor;
  quantidade?: Valor;
  unidade?: string;
  impostoSeletivo?: {
    cst: string;
    cClassTrib: string;
    baseCalculo: Valor;
    quantidade?: Valor;
    unidade?: string;
    impostoInformado?: Valor;
  };
  tributacaoRegular?: { cst: string; cClassTrib: string };
  gComponentesBC?: Componentes;
  aliquotasNominais?: {
    cbs?: Valor;
    ibsEstadual?: Valor;
    ibsMunicipal?: Valor;
    impostoSeletivo?: { adValorem?: Valor; adRem?: Valor };
  };
}

export interface Operacao {
  id: string;
  versao: string;
  dhFatoGerador?: string;
  dataHoraEmissao?: string;
  municipio: number;
  uf?: string;
  tpDoc?: number;
  gCompraGov?: { tpEnteGov: 1 | 2 | 3 | 4 | 5 | 6; tpOperGov?: 1 | 2 | 3 | 4 | 5 };
  itens: ItemOperacao[];
}

export interface Reducao {
  pRedAliq: string;
  pAliqEfet: string;
}

export interface Diferimento {
  pDif: string;
  vDif: string;
}

interface GrupoTributo {
  gDif?: Diferimento;
  gRed?: Reducao;
}

export interface GrupoIbsCbs {
  vBC: string;
  gIBSUF?: GrupoTributo & { pIBSUF: string; vIBSUF: string };
  gIBSMun?: GrupoTributo & { pIBSMun: string; vIBSMun: string };
  vIBS: string;
  gCBS?: GrupoTributo & { pCBS: string; vCBS: string };
  gTribRegular?: {
    CSTReg: string;
    cClassTribReg: string;
    pAliqEfetRegIBSUF: string;
    vTribRegIBSUF: string;
    pAliqEfetRegIBSMun: string;
    vTribRegIBSMun: string;
    pAliqEfetRegCBS: string;
    vTribRegCBS: string;
  };
  gTribCompraGov?: {
    pAliqIBSUF: string;
    vTribIBSUF: string;
    pAliqIBSMun: string;
    vTribIBSMun: string;
    pAliqCBS: string;
    vTribCBS: string;
  };
}

export interface GrupoMonofasico {
  gMonoPadrao?: { qBCMono: string; adRemIBS: string; adRemCBS: string; vIBSMono: string; vCBSMono: string };
  gMonoReten?: { qBCMonoReten: string; adRemIBSReten: string; vIBSMonoReten: string; adRemCBSReten: string; vCBSMonoReten: string };
  gMonoRet?: { qBCMonoRet: string; adRemIBSRet: string; vIBSMonoRet: string; adRemCBSRet: string; vCBSMonoRet: string };
  gMonoDif?: { pDifIBS: string; vIBSMonoDif: string; pDifCBS: string; vCBSMonoDif: string };
  vTotIBSMonoItem: string;
  vTotCBSMonoItem: string;
}

export interface TributacaoDoItem {
  IS?: {
    CSTIS: string;
    cClassTribIS: string;
    vBCIS: string;
    pIS?: string;
    pISEspec?: string;
    adRemIS?: string;
    uTrib?: string;
    qTrib: string;
    vIS: string;
    memoriaCalculo: string;
  };
  IBSCBS: {
    CST: string;
    cClassTrib: string;
    gIBSCBS?: GrupoIbsCbs;
    gIBSCBSMono?: GrupoMonofasico;
    memoriaCalculo: { cbs?: string; ibsUF?: string; ibsMun?: string };
  };
}

export interface TotalDaOperacao {
  tribCalc: {
    ISTot?: { vIS: string };
    IBSCBSTot: {
      vBCIBSCBS: string;
      gIBS: {
        gIBSUF: { vDif: string; vDevTrib: string; vIBSUF: string };
        gIBSMun: { vDif: string; vDevTrib: string; vIBSMun: string };
        vIBS: string;
        vCredPres: string;
        vCredPresCondSus: string;
      };
      gCBS: { vDif: string; vDevTrib: string; vCBS: string; vCredPres: string; vCredPresCondSus: string };
      gMono: { vIBSMono: string; vCBSMono: string; vIBSMonoReten: string; vCBSMonoReten: string; vIBSMonoRet: string; vCBSMonoRet: string };
    };
  };
}

export interface CabecalhoDaOperacao {
  gCompraGov: { tpEnteGov: number; pRedutor: string; tpOperGov?: number };
}

export interface Roc {
  oper?: CabecalhoDaOperacao;
  objetos: { nObj: number; tribCalc: TributacaoDoItem; calculoSimulado: boolean }[];
  total: TotalDaOperacao;
}

export interface ErroDeItem {
  type: string;
  title: string;
  code: string;
  pointer: string;
  detail: string;
}

export interface Observacao {
  oper?: CabecalhoDaOperacao;
  objetos: {
    nObj: number;
    estadoItem: "CALCULADO" | "CALCULO_SIMULADO" | "NAO_CALCULADO" | "INCONSISTENCIA_ENTRADA" | "NAO_IMPLEMENTADO" | "FALHA_TECNICA";
    tribCalc?: TributacaoDoItem;
    erros?: ErroDeItem[];
  }[];
  total?: TotalDaOperacao;
}

export interface OperacaoPedagio {
  dataHoraEmissao: string;
  codigoMunicipioOrigem: number;
  ufMunicipioOrigem: string;
  cst: string;
  cClassTrib: string;
  baseCalculo: Valor;
  trechos: { numero: number; municipio: number; uf: string; extensao: Valor }[];
}

export interface EntradaBaseUnificada extends Componentes {
  anoFatoGerador: number;
  tipoDocumento: number;
  natureza: "BEM" | "SERVICO";
}

export interface EntradaBaseNfse {
  anoFatoGerador: number;
  opSimpNac: 1 | 2 | 3 | 4;
  situacao: "comum" | "salaoParceiro" | "locacao9903";
  vServ?: Valor;
  vDescIncond?: Valor;
  vISSQN?: Valor;
  vPIS?: Valor;
  vCOFINS?: Valor;
  regApIBSCBSSN?: 1 | 2 | 3;
  documentos?: { tpAjusteBC: string; vAjusteAplic: Valor; xTpAjusteBC?: string }[];
  locacao?: { pCopropriedade: Valor; vTotOper: Valor; vDescIncondTot: Valor; somaAjustesLocImoveis: Valor };
}

interface ParcelasComuns {
  anoFatoGerador: number;
  valorBem?: Valor;
  ajusteAcrescimos?: Valor;
  juros?: Valor;
  multas?: Valor;
  encargos?: Valor;
  outrosTributos?: Valor;
  demaisImportancias?: Valor;
  cosip?: Valor;
  ipi?: Valor;
  descontoIncondicional?: Valor;
  icms?: Valor;
  iss?: Valor;
}

export interface EntradaIsMercadorias extends ParcelasComuns {
  freteCobrado?: Valor;
  bonificacao?: Valor;
  devolucaoVendas?: Valor;
}

export interface EntradaCbsIbsMercadorias extends ParcelasComuns {
  frete?: Valor;
  impostoSeletivo?: Valor;
  pis?: Valor;
  pisImportacao?: Valor;
  cofins?: Valor;
  cofinsImportacao?: Valor;
}

export interface SaidaBaseUnificada {
  avisos: string[];
  baseIS: NumeroExato;
  baseRG: NumeroExato;
  baseSN: NumeroExato;
}

export interface SaidaBaseNfse {
  avisos: string[];
  baseRG: NumeroExato | null;
  baseSN: NumeroExato | null;
  erros: { codigo: string; mensagem: string }[];
}

export interface SaidaBaseMercadorias {
  baseCalculo: NumeroExato;
}

export interface ModalidadesDeBase {
  "base-calculo-unificada": [EntradaBaseUnificada, SaidaBaseUnificada];
  "base-calculo-unificada-nfse": [EntradaBaseNfse, SaidaBaseNfse];
  "is-mercadorias": [EntradaIsMercadorias, SaidaBaseMercadorias];
  "cbs-ibs-mercadorias": [EntradaCbsIbsMercadorias, SaidaBaseMercadorias];
}

export interface Versao {
  motor: string;
  base: string;
  data: string;
  motorSimples: string;
}
