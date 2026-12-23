import type { Violacao } from "../nucleo/entrada.js";
import { ErroDeCalculo, MENSAGEM_INESPERADA } from "../nucleo/erros.js";
import { ordinal } from "../nucleo/ordem.js";
import type { TabelasDoMotor } from "../nucleo/tabelas.js";
import type { ErroDeItem, EstadoItem } from "../tipos.js";
import { REGRA_NAO_PREVISTA, REGRAS, VALIDACOES } from "./codigos.js";

/** Erro 422 com a lista dos problemas em `erros`. */
export class ErroDeItens extends ErroDeCalculo {
  constructor(
    readonly erros: ErroDeItem[],
    opcoes?: ErrorOptions,
  ) {
    super("ErrosCalculo", `O cálculo contém ${erros.length} erro(s).`, 422, opcoes);
    this.name = "ErroDeItens";
  }
}

const RAIZ = "http://localhost/calculadora/observabilidade/erros?codigo=";
const RAIZ_API = "http://localhost/api/calculadora/observabilidade/erros?codigo=";
const VALIDACAO_SEM_CATEGORIA = { codigo: "VAL-000", titulo: "Erro de validação não categorizado" };

const chaveDeOrdem = ({ pointer, code, detail }: ErroDeItem): string => `${pointer}|${code}|${detail}`;

function recebido(valor: unknown): string {
  if (valor === undefined) return "";
  return `, recebido: '${Array.isArray(valor) ? "[]" : String(valor)}'`;
}

function ponteiroDe(caminho: string, indice: number | undefined): string {
  if (indice !== undefined) return `#/itens/${indice}/${caminho}`;
  return "#/" + caminho.replace(/\[(\d+)]/g, "/$1").replaceAll(".", "/");
}

function detalheDaViolacao(violacao: Violacao, indice: number | undefined): ErroDeItem {
  const { anotacao, caminho, mensagem, valor } = violacao;
  const { codigo, titulo } = VALIDACOES[anotacao] ?? VALIDACAO_SEM_CATEGORIA;
  return {
    type: (indice === undefined ? RAIZ : RAIZ_API) + codigo,
    title: titulo,
    code: codigo,
    pointer: ponteiroDe(caminho, indice),
    detail: `Campo '${caminho}' ${mensagem}${recebido(valor)}`,
  };
}

export function validacoes(violacoes: Violacao[], indice?: number): ErroDeItem[] {
  return violacoes
    .map((violacao) => detalheDaViolacao(violacao, indice))
    .sort((primeiro, segundo) => ordinal(chaveDeOrdem(primeiro), chaveDeOrdem(segundo)));
}

export function detalheDaExcecao(
  tabelas: TabelasDoMotor,
  excecao: unknown,
  indice: number,
): { erro: ErroDeItem; estado: EstadoItem } {
  const nome = excecao instanceof ErroDeCalculo ? excecao.codigo : "";
  const regra = (Object.hasOwn(REGRAS, nome) ? REGRAS[nome] : undefined) ?? REGRA_NAO_PREVISTA;
  const { codigo, campo, estado = "INCONSISTENCIA_ENTRADA" } = regra;
  const erro = {
    type: RAIZ_API + codigo,
    title: tabelas.problema(nome).titulo,
    code: codigo,
    pointer: campo === undefined ? `#/itens/${indice}` : `#/itens/${indice}/${campo}`,
    detail: excecao instanceof Error ? excecao.message : MENSAGEM_INESPERADA,
  };
  return { erro, estado };
}
