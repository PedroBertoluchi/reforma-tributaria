import { Decimal } from "../nucleo/decimal.js";
import type { Violacao } from "../nucleo/entrada.js";
import { ErroDeCalculo } from "../nucleo/erros.js";
import type { Base } from "../nucleo/tabelas.js";
import { REGRAS, VALIDACOES, type EstadoItem } from "./codigos.js";

export interface Detalhe {
  type: string;
  title: string;
  code: string;
  pointer: string;
  detail: string;
}

export class ErroDeItens extends ErroDeCalculo {
  constructor(readonly erros: Detalhe[]) {
    super("ErrosCalculo", `O cálculo contém ${erros.length} erro(s).`, 422);
  }
}

const RAIZ = "http://localhost/calculadora/observabilidade/erros?codigo=";
const RAIZ_API = "http://localhost/api/calculadora/observabilidade/erros?codigo=";

const ordinal = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);
const chave = (d: Detalhe): string => `${d.pointer}|${d.code}|${d.detail}`;

function recebido(v: unknown): string {
  if (v === undefined) return "";
  return `, recebido: '${Array.isArray(v) ? "[]" : v instanceof Decimal ? v.toString() : String(v)}'`;
}

export function validacoes(violacoes: Violacao[], indice?: number): Detalhe[] {
  return violacoes
    .map((v): Detalhe => {
      const [code, title] = VALIDACOES[v.anotacao] ?? ["VAL-000", "Erro de validação não categorizado"];
      const pointer = indice === undefined ? "#/" + v.caminho.replace(/\[(\d+)]/g, "/$1").replaceAll(".", "/") : `#/itens/${indice}/${v.caminho}`;
      return { type: (indice === undefined ? RAIZ : RAIZ_API) + code, title, code, pointer, detail: `Campo '${v.caminho}' ${v.mensagem}${recebido(v.valor)}` };
    })
    .sort((a, b) => ordinal(chave(a), chave(b)));
}

export function excecao(b: Base, e: unknown, indice: number): { erro: Detalhe; estado: EstadoItem } {
  const codigo = e instanceof ErroDeCalculo ? e.codigo : "";
  const regra = Object.hasOwn(REGRAS, codigo) ? REGRAS[codigo] : undefined;
  const [code, campo, estado] = regra ?? ["CAL-999", undefined, "FALHA_TECNICA" as const];
  return {
    erro: {
      type: RAIZ_API + code,
      title: b.problema(codigo).titulo,
      code,
      pointer: campo === undefined ? `#/itens/${indice}` : `#/itens/${indice}/${campo}`,
      detail: e instanceof Error ? e.message : "Erro inesperado",
    },
    estado: estado ?? "INCONSISTENCIA_ENTRADA",
  };
}
