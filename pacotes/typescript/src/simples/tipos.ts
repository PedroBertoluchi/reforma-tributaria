import type { ErroDeItem, EstadoItem, Valor } from "../tipos.js";

type Codigo = number | string;

/** Item da operação do Simples Nacional. */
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

/** Item da apuração não assistida, com os campos do ISS. */
export interface ItemSimplesNaoAssistido extends ItemSimples {
  tribISSQN?: Codigo;
  tpRetISSQN?: Codigo;
  tpBM?: Codigo;
}

/** Entrada da apuração assistida. */
export interface OperacaoSimples {
  id: string;
  versao: string;
  /** Data do fato gerador, AAAA-MM-DD. */
  data: string;
  tpDoc: Codigo;
  CRT: Codigo;
  tpRegimeIBSCBS?: Codigo;
  tpEnteGov?: Codigo;
  itens: ItemSimples[];
}

/** Alíquotas efetivas de CBS e IBS, em percentual. */
export interface ParDeAliquotas {
  pCBSSN?: Valor;
  pIBSSN?: Valor;
}

/** Alíquotas de um anexo com ISS, com o par sem redistribuição. */
export interface AnexoComIss extends ParDeAliquotas {
  semRedistribuicaoISS?: ParDeAliquotas;
}

/** Linha de alíquotas efetivas do contribuinte. */
export interface AliquotasEfetivas {
  fatorR?: boolean;
  impedimentoSublimite?: boolean;
  anexoI?: ParDeAliquotas;
  anexoII?: ParDeAliquotas;
  anexoIII?: AnexoComIss;
  anexoIV?: AnexoComIss;
  anexoV?: AnexoComIss;
}

/** Entrada da apuração não assistida. */
export interface OperacaoSimplesNaoAssistida {
  id: string;
  versao: string;
  /** Data do fato gerador, AAAA-MM-DD. */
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

/** Modo de apuração do Simples Nacional. */
export type Apuracao = "assistida" | "naoAssistida";

/** Resultado do processamento de um item. */
export type EstadoItemSimples = Exclude<EstadoItem, "CALCULO_SIMULADO"> | "NAO_CALCULADO";

/** Forma do par de alíquotas aplicado. */
export type TipoAliquota = "SEM_ALIQUOTA" | "PAR_UNICO" | "COM_REDISTRIBUICAO" | "SEM_REDISTRIBUICAO";

/** Regra que escolheu o par de alíquotas. */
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

/** Desfecho da busca das alíquotas de um item. */
export type MotivoResolucao =
  | "ATIVIDADE_INADMISSIVEL_NO_DOCUMENTO"
  | "ATIVIDADE_SEM_ANEXO"
  | "FATOR_R_AUSENTE"
  | "RESOLVIDA"
  | "ANEXO_SEM_ALIQUOTA"
  | "ATIVIDADE_DESCONHECIDA"
  | "ITEM_NAO_IMPLEMENTADO";

/** Motivo de um item ficar sem cálculo. */
export interface MotivoNaoCalculo {
  codigo: string;
  descricao: string;
}

/** Receita bruta e tributos de um item. */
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

/** Item processado, com o estado, os tributos ou os erros. */
export interface ObjetoSimples {
  nObj: number;
  estadoItem: EstadoItemSimples;
  motivoEstado?: MotivoNaoCalculo;
  tribCalc?: TributacaoSimples;
  erros?: ErroDeItem[];
}

/** Alíquotas escolhidas para um item. */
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

/** Alíquotas escolhidas na apuração não assistida. */
export interface ResolucaoAliquotas {
  fatorR: boolean | null;
  indSublimite: boolean;
  itens: ResolucaoItem[];
  avisos: string[];
}

/** Soma dos itens calculados. */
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

/** Cabeçalho da operação calculada. */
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

/** Resultado do Simples Nacional. */
export interface SaidaSimples {
  oper: OperacaoSimplesCalculada;
  resolucaoAliquotas?: ResolucaoAliquotas;
  objetos: ObjetoSimples[];
  total?: TotalSimples;
}
