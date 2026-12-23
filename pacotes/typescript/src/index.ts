export { Calculadora, type Resposta } from "./calculadora.js";
export { ErroDeCalculo } from "./nucleo/erros.js";
export { ErroDeItens } from "./observabilidade/erros.js";
export { aliquotaDoSeletivo, cobranca } from "./consultas/seletivo.js";
export type {
  AliquotaDoSeletivo,
  Cobranca,
  FonteDoComplemento,
  SemPercentualFixo,
  VarianteDoSeletivo,
} from "./consultas/seletivo.js";
export type * from "./tipos.js";
export type { Nucleo } from "./nucleo/tabelas.js";
export type { AliquotaVigente, Complemento, SiglaDoTributo } from "./consultas/aliquotas.js";
export type { Classificacao, Municipio, Situacao } from "./consultas/listas.js";
export type { Nomenclatura, TratamentoDoItem } from "./consultas/tratamentos.js";
