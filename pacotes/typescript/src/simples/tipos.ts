import type { Valor } from "../tipos.js";

type Codigo = number | string;

export interface ItemSimples {
  numero: Codigo;
  cAtivSN?: Codigo;
  cClassTrib: string;
  ncm?: string;
  nbs?: string;
  baseCalculo: Valor;
  valorImpostoSeletivo?: Valor;
  pIBSSN?: Valor;
  pCBSSN?: Valor;
}

export interface ItemSimplesNaoAssistido extends ItemSimples {
  tribISSQN?: Codigo;
  tpRetISSQN?: Codigo;
  tpBM?: Codigo;
}

export interface OperacaoSimples {
  id: string;
  versao: string;
  data: string;
  tpDoc: Codigo;
  CRT: Codigo;
  tpRegimeIBSCBS?: Codigo;
  tpEnteGov?: Codigo;
  itens: ItemSimples[];
}

export interface ParDeAliquotas {
  pCBSSN?: Valor;
  pIBSSN?: Valor;
}

export interface AnexoComIss extends ParDeAliquotas {
  semRedistribuicaoISS?: ParDeAliquotas;
}

export interface AliquotasEfetivas {
  fatorR?: boolean;
  impedimentoSublimite?: boolean;
  anexoI?: ParDeAliquotas;
  anexoII?: ParDeAliquotas;
  anexoIII?: AnexoComIss;
  anexoIV?: AnexoComIss;
  anexoV?: AnexoComIss;
}

export interface OperacaoSimplesNaoAssistida {
  id: string;
  versao: string;
  data: string;
  tpDoc: Codigo;
  CRT?: Codigo;
  tpRegimeIBSCBS?: Codigo;
  opSimpNac?: Codigo;
  regApIBSCBSSN?: Codigo;
  regApTribSN?: Codigo;
  tpEnteGov?: Codigo;
  aliquotasEfetivas?: AliquotasEfetivas;
  itens: ItemSimplesNaoAssistido[];
}

export type Apuracao = "assistida" | "naoAssistida";

export type EstadoItemSimples = "CALCULADO" | "NAO_CALCULADO" | "INCONSISTENCIA_ENTRADA" | "NAO_IMPLEMENTADO" | "FALHA_TECNICA";

export type TipoAliquota = "SEM_ALIQUOTA" | "PAR_UNICO" | "COM_REDISTRIBUICAO" | "SEM_REDISTRIBUICAO";

export type RegraAliquota =
  | "DOCUMENTO"
  | "ATIVIDADE_NAO_TRIBUTADA"
  | "ANEXO_SEM_ISS"
  | "ISS_FORA_DO_SIMPLES"
  | "ATIVIDADE_SEM_ISS"
  | "ISS_NAO_INCIDE"
  | "ISENCAO_MUNICIPAL"
  | "ISS_RETIDO"
  | "PADRAO";

export type MotivoResolucao =
  | "ATIVIDADE_INADMISSIVEL_NO_DOCUMENTO"
  | "ATIVIDADE_SEM_ANEXO"
  | "FATOR_R_AUSENTE"
  | "RESOLVIDA"
  | "ANEXO_SEM_ALIQUOTA"
  | "ATIVIDADE_DESCONHECIDA"
  | "ITEM_NAO_IMPLEMENTADO";

export interface ErroSimples {
  type: string;
  title: string;
  code: string;
  pointer: string;
  detail: string;
}

export interface MotivoNaoCalculo {
  codigo: string;
  descricao: string;
}

export interface TributacaoSimples {
  vRBSNitem: string;
  tpRBSN: number;
  tpRBSNDescricao: string;
  vBC?: string;
  pIBSSN?: string;
  vIBSSN?: string;
  vIBSPendSusp?: string;
  pCBSSN?: string;
  vCBSSN?: string;
  vCBSPendSusp?: string;
  IS?: { valor: string };
  totalItem?: string;
  memoriaCalculo?: { cbs: string; ibs?: string };
}

export interface ObjetoSimples {
  nObj: number;
  estadoItem: EstadoItemSimples;
  motivoEstado?: MotivoNaoCalculo;
  tribCalc?: TributacaoSimples;
  erros?: ErroSimples[];
}

export interface ResolucaoItem {
  numero: number | null;
  cAtivSN: string | null;
  anexoAplicado: string | null;
  tipoAliquota: TipoAliquota | null;
  regraAliquota: RegraAliquota | null;
  pIBSSN: string | null;
  pCBSSN: string | null;
  motivo: MotivoResolucao;
  avisos: string[];
}

export interface ResolucaoAliquotas {
  fatorR: boolean | null;
  indSublimite: boolean;
  itens: ResolucaoItem[];
  avisos: string[];
}

export interface TotalSimples {
  vRBSNtot: string;
  vBC?: string;
  vIBSSNtot?: string;
  vIBSSNtotPendSusp?: string;
  vCBSSNtot?: string;
  vCBSSNtotPendSusp?: string;
  totalIs?: string;
  totalTributos?: string;
}

export interface OperacaoSimplesCalculada {
  data: string;
  tpDoc: string;
  CRT?: string;
  tpRegimeIBSCBS?: string;
  opSimpNac?: string;
  regApIBSCBSSN?: string;
  regApTribSN?: string;
  tpEnteGov?: string;
  regimeApuracao?: string;
}

export interface SaidaSimples {
  oper: OperacaoSimplesCalculada;
  resolucaoAliquotas?: ResolucaoAliquotas;
  objetos: ObjetoSimples[];
  total?: TotalSimples;
}
