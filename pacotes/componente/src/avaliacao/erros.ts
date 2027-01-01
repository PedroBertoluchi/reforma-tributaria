import { ErroDeCalculo } from "@bertoluchi/reforma-tributaria";
import type { Tipo } from "../motor.js";

export interface Traducao {
  codigo: string;
  texto: string;
  tecnico: boolean;
}

const COMBINACAO = "Essa combinação de CST e classificação não vale nessa data. Escolha outra na lista.";
const TRATAMENTO = "Esse tratamento não vale para esse produto. Toque em Meu caso é outro para ver os que valem.";
const REGULAR = "O grupo de tributação regular não combina com esse tratamento.";
const COMPLETAR = "Falta completar o código. Escolha um item mais específico na lista.";
const LOCAL = "Escolha o município na lista do estado.";
const CONFERIR = "Confira o valor: ele precisa ser informado e não pode ser menor que a base do Imposto Seletivo.";
const CODIGO = "Esse código não existe na tabela para essa data. Busque pelo nome.";
const SEM_ALIQUOTA = "Não há alíquota definida para essa data. Informe a que quer testar.";
const DADOS_DO_SELETIVO = "Este produto paga Imposto Seletivo. Informe os dados dele.";

const ERROS: Record<string, [codigo: string, texto: string]> = {
  "ncm-nbs-simultaneas": ["REG-001", "Escolha um produto ou um serviço, não os dois."],
  "ncm-nao-encontrada": ["REG-002", CODIGO],
  "nbs-nao-encontrada": ["REG-003", CODIGO],
  "situacao-tributaria-nao-encontrada": ["REG-004", COMBINACAO],
  "classificacao-tributaria-nao-encontrada": ["REG-005", COMBINACAO],
  "classificacao-tributaria-nao-vinculada-situacao-tributaria": ["REG-006", COMBINACAO],
  "erro-nomenclatura": ["REG-007", TRATAMENTO],
  "tratamento-classificacao-nao-encontrado": ["REG-008", COMBINACAO],
  "grupo-tributacao-regular-nao-informado": ["REG-009", REGULAR],
  "incompatibilidade-suspensao": ["REG-010", "Esse tratamento não aceita suspensão. Escolha outro."],
  "ncm-nao-vinculada": ["REG-011", TRATAMENTO],
  "nbs-nao-vinculada": ["REG-012", TRATAMENTO],
  "dados-imposto-seletivo-nao-informados": ["REG-013", DADOS_DO_SELETIVO],
  "dados-imposto-seletivo-informados-indevidamente": [
    "REG-014",
    "Este item não paga Imposto Seletivo. Remova os dados dele.",
  ],
  "ncm-completo-nao-informado": ["REG-015", COMPLETAR],
  "nbs-completo-nao-informado": ["REG-016", COMPLETAR],
  "municipio-nao-pertencente-uf": ["REG-018", LOCAL],
  "municipio-nao-encontrado": ["REG-019", LOCAL],
  "uf-nao-encontrada": ["REG-020", LOCAL],
  "fato-gerador-nao-informada": ["REG-021", "Informe a data da venda."],
  "grupo-tributacao-regular-informado-indevidamente": ["REG-022", REGULAR],
  "base-calculo-nao-informada": ["REG-025", CONFERIR],
  "base-calculo-inconsistente": ["REG-026", CONFERIR],
  "base-calculo-menor-base-calculo-imposto-seletivo": ["REG-027", CONFERIR],
  "aliquota-imposto-seletivo-nao-informada": ["REG-035", DADOS_DO_SELETIVO],
  "aliquotas-nominais-informadas-indevidamente": [
    "REG-036",
    "Nessa data a alíquota é a oficial. Remova a que foi digitada.",
  ],
  "aliquotas-nominais-nao-informadas": ["REG-037", SEM_ALIQUOTA],
  "aliquota-nao-encontrada": ["CAL-001", SEM_ALIQUOTA],
  "aliquota-padrao-nao-encontrada": ["CAL-002", SEM_ALIQUOTA],
  "aliquota-referencia-nao-encontrada": ["CAL-003", SEM_ALIQUOTA],
  "aliquota-ad-rem-nao-encontrada": ["CAL-004", SEM_ALIQUOTA],
  "erro-falta-implementacao": [
    "CAL-007",
    "Esse tipo de operação ainda não é calculado por esta calculadora. Não mostramos um número aproximado.",
  ],
};

const SEM_REDUTOR =
  "A Receita ainda não publicou o redutor da compra do governo para essa data. O número não foi calculado.";

export const FALHA_TECNICA = "Algo deu errado na nossa conta. O número não foi calculado.";

export function traduzirErro(tipo: string, detalhe = ""): Traducao {
  const chave = tipo.slice(tipo.lastIndexOf("/") + 1);
  const achado = Object.hasOwn(ERROS, chave) ? ERROS[chave] : undefined;
  if (achado) {
    const [codigo, texto] = achado;
    return { codigo, texto, tecnico: false };
  }
  if (chave === "erro-generico-validacao" && /quantidade/i.test(detalhe)) {
    return { codigo: "REG-023", texto: "Informe a quantidade e a unidade.", tecnico: false };
  }
  if (/redutor de compra governamental/i.test(detalhe)) {
    return { codigo: "CAL-REDUTOR", texto: SEM_REDUTOR, tecnico: false };
  }
  return { codigo: chave || "desconhecido", texto: FALHA_TECNICA, tecnico: true };
}

export function traduzirExcecao(falha: unknown, tipo: Tipo | null): Traducao {
  if (!(falha instanceof ErroDeCalculo)) return traduzirErro("falha");
  const { codigo } = falha;
  if (!/NaoEncontrada$|CampoInvalido/.test(codigo)) return { codigo, texto: FALHA_TECNICA, tecnico: true };
  return traduzirErro(tipo === "nbs" ? "nbs-nao-encontrada" : "ncm-nao-encontrada");
}
