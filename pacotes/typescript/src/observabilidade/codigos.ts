import type { EstadoItem } from "../tipos.js";

export interface Validacao {
  codigo: string;
  titulo: string;
}

export const VALIDACOES: Record<string, Validacao> = {
  NotNull: { codigo: "VAL-001", titulo: "Campo obrigatório não informado" },
  NotBlank: { codigo: "VAL-002", titulo: "Campo obrigatório em branco" },
  NotEmpty: { codigo: "VAL-003", titulo: "Lista ou campo não pode estar vazio" },
  Size: { codigo: "VAL-004", titulo: "Tamanho fora do intervalo permitido" },
  Min: { codigo: "VAL-005", titulo: "Valor abaixo do mínimo permitido" },
  Max: { codigo: "VAL-006", titulo: "Valor acima do máximo permitido" },
  DecimalMin: { codigo: "VAL-007", titulo: "Valor decimal abaixo do mínimo permitido" },
  DecimalMax: { codigo: "VAL-008", titulo: "Valor decimal acima do máximo permitido" },
  Pattern: { codigo: "VAL-009", titulo: "Formato inválido" },
  Digits: { codigo: "VAL-010", titulo: "Quantidade de dígitos inválida" },
  Positive: { codigo: "VAL-012", titulo: "Valor deve ser positivo" },
  PositiveOrZero: { codigo: "VAL-013", titulo: "Valor deve ser positivo ou zero" },
};

export interface Regra {
  codigo: string;
  campo?: string;
  estado?: EstadoItem;
}

export const REGRA_NAO_PREVISTA: Regra = { codigo: "CAL-999", estado: "FALHA_TECNICA" };

export const REGRAS: Record<string, Regra> = {
  CampoInvalido: { codigo: "REG-024" },
  NcmNbsSimultaneas: { codigo: "REG-001" },
  NcmNaoEncontrada: { codigo: "REG-002", campo: "ncm" },
  NbsNaoEncontrada: { codigo: "REG-003", campo: "nbs" },
  SituacaoTributariaNaoEncontrada: { codigo: "REG-004", campo: "cst" },
  ClassificacaoTributariaNaoEncontrada: { codigo: "REG-005", campo: "cClassTrib" },
  ClassificacaoTributariaNaoVinculadaSituacaoTributaria: { codigo: "REG-006", campo: "cClassTrib" },
  TratamentoClassificacaoNaoEncontrado: { codigo: "REG-008", campo: "cClassTrib" },
  TributacaoRegularNaoInformada: { codigo: "REG-009", campo: "tributacaoRegular" },
  IncompatibilidadeSuspensao: { codigo: "REG-010", campo: "tributacaoRegular/cClassTrib" },
  NcmNaoVinculada: { codigo: "REG-011", campo: "ncm" },
  NbsNaoVinculada: { codigo: "REG-012", campo: "nbs" },
  ImpostoSeletivoNaoInformado: { codigo: "REG-013", campo: "impostoSeletivo" },
  NcmCompletoNaoInformado: { codigo: "REG-015", campo: "ncm" },
  NbsCompletoNaoInformado: { codigo: "REG-016", campo: "nbs" },
  MunicipioNaoPertencente: { codigo: "REG-018" },
  MunicipioNaoEncontrado: { codigo: "REG-019" },
  UfNaoEncontrada: { codigo: "REG-020" },
  DataFatoGeradorNaoInformada: { codigo: "REG-021" },
  ErroGenericoValidacao: { codigo: "REG-023" },
  BaseCalculoNaoInformada: { codigo: "REG-025", campo: "baseCalculo" },
  BaseCalculoInconsistente: { codigo: "REG-026", campo: "baseCalculo" },
  BaseCalculoMenorBaseCalculoImpostoSeletivo: { codigo: "REG-027", campo: "baseCalculo" },
  TipoDfeNaoEncontrado: { codigo: "REG-028", campo: "tpDoc" },
  ClassificacaoTributariaNaoVinculadaTipoDfe: { codigo: "REG-029", campo: "cClassTrib" },
  NomenclaturaIncompativelTipoDfe: { codigo: "REG-030" },
  ImpostoSeletivoNaoAdmitidoTipoDfe: { codigo: "REG-032", campo: "impostoSeletivo" },
  NomenclaturaObrigatoriaNaoInformada: { codigo: "REG-033" },
  BaseCalculoComponentesInconsistente: { codigo: "REG-034", campo: "baseCalculo" },
  AliquotaImpostoSeletivoNaoInformada: { codigo: "REG-035", campo: "aliquotasNominais/impostoSeletivo" },
  AliquotasNominaisInformadasIndevidamente: { codigo: "REG-036", campo: "aliquotasNominais" },
  AliquotasNominaisNaoInformadas: { codigo: "REG-037", campo: "aliquotasNominais" },
  TipoDfeNaoTratado: { codigo: "REG-038", campo: "tpDoc" },
  AliquotaNaoEncontrada: { codigo: "CAL-001", estado: "FALHA_TECNICA" },
  AliquotaReferenciaNaoEncontrada: { codigo: "CAL-003", estado: "FALHA_TECNICA" },
  TipoAliquotaDesconhecido: { codigo: "CAL-006", estado: "FALHA_TECNICA" },
  ErroFaltaImplementacao: { codigo: "CAL-007", campo: "cClassTrib", estado: "NAO_IMPLEMENTADO" },
  TratamentoTributarioNaoEncontrado: { codigo: "CAL-009", estado: "FALHA_TECNICA" },
  PercentualReducaoNaoEncontrado: { codigo: "CAL-010", estado: "FALHA_TECNICA" },
  FundamentacaoClassificacaoNaoEncontrada: { codigo: "CAL-011", estado: "FALHA_TECNICA" },
};
