import type { Registro } from "../nucleo/linhas.js";
import type { RegraAliquota, TipoAliquota } from "./tipos.js";

export const VOCABULARIO = { CRT: "CRT", NFSE: "NFSE" } as const;

export type VocabularioRegime = (typeof VOCABULARIO)[keyof typeof VOCABULARIO];

export type DestinoDoValor = "DEVIDO" | "PENDENTE_SUSPENSO" | "ZERO";

export interface LinhaAtividade extends Registro {
  ordem: number;
  descricao: string;
  anexoSemFatorR: string | null;
  anexoComFatorR: string | null;
  rotulo: string;
  rotuloCurto: string;
  cativsn: string;
  inNaoTributavel: boolean;
  inIssNoSimples: boolean;
  inAdmiteBeneficioMunicipal: boolean;
}

export interface LinhaEnquadramento extends Registro {
  vocabularioRegime: VocabularioRegime;
  crt: number | null;
  tpregimeibscbs: number | null;
  opsimpnac: number | null;
  regapibscbssn: number | null;
  rasnId: number;
}

export interface LinhaRegime extends Registro {
  cd: string;
  descricao: string;
  inCalculaTributos: boolean;
  inGeraIbs: boolean | null;
  destinoDevido: DestinoDoValor | null;
  destinoPendenteSuspenso: DestinoDoValor | null;
}

export interface LinhaSituacaoIss extends Registro {
  campo: string;
  valor: string;
  regra: RegraAliquota;
  tipoAliquota: TipoAliquota;
  ordem: number;
}

export interface LinhaTipoDfeAtividade extends Registro {
  atsnId: number;
  tpdfId: number;
}

export interface LinhaDocumentoDeCalculo extends Registro {
  tpdfId: number;
  vocabularioRegime: VocabularioRegime;
  casasAliquotaCalculo: number | null;
  maximoItens: number | null;
  inAdmiteIs: boolean;
}

export interface LinhaReceita extends Registro {
  cd: number;
  descricao: string;
  inCompoeReceita: boolean;
  inIsCompoeReceita: boolean;
  fatorReceita: string;
  inPendenteSuspenso: boolean;
  inExigeAliquota: boolean;
  inVedadoNaoTributavel: boolean;
  vocabularioRegime: VocabularioRegime | null;
}

export interface LinhaTransicaoCompraGov extends Registro {
  fator: string;
}

export interface LinhasDoSimples {
  atividades: LinhaAtividade;
  enquadramentosRegime: LinhaEnquadramento;
  regimesApuracao: LinhaRegime;
  situacoesIssParAliquota: LinhaSituacaoIss;
  tiposDfeAtividades: LinhaTipoDfeAtividade;
  tiposDfeCalculo: LinhaDocumentoDeCalculo;
  tiposReceitaBruta: LinhaReceita;
  transicoesAliquotaCompraGov: LinhaTransicaoCompraGov;
}
