export interface Vigencia {
  inicio: string;
  fim: string | null;
}

export interface Registro extends Vigencia {
  id: number;
}

export interface LinhaAliquotaAdRem extends Registro {
  tributo: number;
  unidade: number;
  valor: string | null;
}

export interface LinhaAliquotaAdValorem extends Registro {
  classificacao: number | null;
  tributo: number;
  valor: string | null;
}

export interface LinhaAliquotaDeProduto extends Registro {
  ncm: string;
  aliquota: number;
}

export interface LinhaAliquotaDeServico extends Registro {
  nbs: string;
  aliquota: number;
}

export type FormaDeAplicacao = "SUBSTITUICAO" | "ACRESCIMO" | "DECRESCIMO";

export const TIPO_DE_ALIQUOTA = {
  PADRAO: "Padrão",
  REFERENCIA: "Uniforme nacional (referência)",
  SETORIAL: "Uniforme setorial",
  FIXA: "Fixa",
  SEM: "Sem alíquota",
  COMBINADAS: "Alíquotas Combinadas (Ad Valorem e Ad Rem)",
} as const;

export type TipoDeAliquotaDaClassificacao = (typeof TIPO_DE_ALIQUOTA)[keyof typeof TIPO_DE_ALIQUOTA];

export interface LinhaAliquotaPadrao extends Registro {
  referencia: number;
  uf: number | null;
  municipio: number | null;
  valor: string | null;
  formaAplicacao: FormaDeAplicacao | null;
}

export interface LinhaAliquotaReferencia extends Registro {
  tributo: number;
  valor: string | null;
}

export interface LinhaClassificacao extends Registro {
  codigo: string;
  situacao: number;
  tipoAliquota: TipoDeAliquotaDaClassificacao;
  nomenclatura: string | null;
  memoriaCalculo: string | null;
  tpRBSN: string;
  gMonoPadrao: boolean;
  gMonoReten: boolean;
  gMonoRet: boolean;
  gMonoDif: boolean;
}

export interface LinhaExcecao extends Registro {
  vinculo: number;
  ncm?: string;
  nbs?: string;
}

export interface LinhaFundamentacao extends Registro {
  classificacao: number;
  textoCurto: string | null;
}

export interface LinhaMunicipio {
  codigo: number;
  uf: number;
}

export interface LinhaCodigo extends Vigencia {
  codigo: string;
}

export interface LinhaAnexo extends Registro {
  classificacao: number;
  ncm?: string;
  nbs?: string;
}

export interface LinhaPercentualReducao extends Registro {
  classificacao: number;
  tributo: number;
  valor: string;
}

export interface LinhaValor extends Registro {
  valor: string;
}

export interface LinhaSituacao extends Registro {
  cst: string;
  gIBSCBS: boolean;
  gIBSCBSMono: boolean;
  gRed: boolean;
  gDif: boolean;
  gTransfCred: boolean;
  gCredPresIBSZFM: boolean;
  gAjusteCompet: boolean;
}

export interface LinhaTipoDfe extends Registro {
  tipo: number;
  sigla: string;
  permiteNcmZero: boolean;
  possuiTratamento: boolean;
}

export interface LinhaTipoDfeClassificacao extends Registro {
  classificacao: number;
  tipoDfe: number;
}

export interface LinhaTratamento extends Registro {
  descricao: string | null;
  aliquota: string | null;
  aliquotaEfetiva: string | null;
  baseCalculo: string;
  tributoCalculado: string;
  tributoDevido: string | null;
  percentualDiferimento: string | null;
  valorDiferimento: string | null;
  incompativelComSuspensao: boolean;
  exigeTributacaoRegular: boolean;
  possuiPercentualReducao: boolean;
  possuiAjuste: boolean;
  possuiMonofasia: boolean;
}

export interface LinhaTratamentoClassificacao extends Registro {
  classificacao: number;
  tratamento: number;
}

export interface LinhaTributoSituacao extends Registro {
  situacao: number;
  tributo: number;
}

export interface LinhaUf {
  codigo: number;
  sigla: string;
}

export interface LinhaUnidade extends Registro {
  sigla: string;
}

export interface LinhasDoMotor {
  aliquotasAdRem: LinhaAliquotaAdRem;
  aliquotasAdRemProduto: LinhaAliquotaDeProduto;
  aliquotasAdValorem: LinhaAliquotaAdValorem;
  aliquotasAdValoremProduto: LinhaAliquotaDeProduto;
  aliquotasAdValoremServico: LinhaAliquotaDeServico;
  aliquotasPadrao: LinhaAliquotaPadrao;
  aliquotasReferencia: LinhaAliquotaReferencia;
  classificacoes: LinhaClassificacao;
  excecoesAdRemProduto: LinhaExcecao;
  excecoesAdValoremProduto: LinhaExcecao;
  excecoesAdValoremServico: LinhaExcecao;
  excecoesNbsAplicavel: LinhaExcecao;
  excecoesNcmAplicavel: LinhaExcecao;
  fundamentacoes: LinhaFundamentacao;
  municipios: LinhaMunicipio;
  nbs: LinhaCodigo;
  nbsAplicavel: LinhaAnexo;
  ncm: LinhaCodigo;
  ncmAplicavel: LinhaAnexo;
  percentuaisReducao: LinhaPercentualReducao;
  redutoresCompraGovernamental: LinhaValor;
  situacoesTributarias: LinhaSituacao;
  tiposDfe: LinhaTipoDfe;
  tiposDfeClassificacoes: LinhaTipoDfeClassificacao;
  transferenciasCbs: LinhaValor;
  tratamentos: LinhaTratamento;
  tratamentosClassificacoes: LinhaTratamentoClassificacao;
  tributosSituacoes: LinhaTributoSituacao;
  ufs: LinhaUf;
  unidadesMedida: LinhaUnidade;
}
