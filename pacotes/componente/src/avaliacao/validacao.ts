import type { Venda } from "../estado.js";
import { dinheiroValido, lerQuantidade, lerTaxa } from "../numeros.js";

export const CAMPOS_OPCIONAIS = [
  "quantidade",
  "seletivoQuantidade",
  "seletivoBase",
  "seletivoInformado",
  "seletivoAdRem",
] as const;

export type CampoValidado =
  (typeof CAMPOS_OPCIONAIS)[number] | "macos" | "taxaSeletivo" | "cbs" | "ibsEstadual" | "ibsMunicipal";

export type Erros = ReadonlyMap<CampoValidado, string>;

const ERRO_QUANTIDADE = "Use só números, por exemplo 1.000 ou 1,5.";
const ERRO_DINHEIRO = "Use só números, por exemplo 1.234,50.";
const ERRO_PERCENTUAL = "Informe um percentual de 0 a 100, por exemplo 10,4.";
const ERRO_POR_UNIDADE = "Informe um valor de 0 a 100, por exemplo 3,50.";

interface Regra {
  campo: CampoValidado;
  digitado: (venda: Venda, ano: number) => string | undefined;
  vale: (texto: string) => boolean;
  mensagem: string;
}

const quantidadeValida = (texto: string): boolean => lerQuantidade(texto) !== null;
const quantidadePositiva = (texto: string): boolean => Number(lerQuantidade(texto)) > 0;
const taxaValida = (texto: string): boolean => lerTaxa(texto) !== null;

const regra = (campo: CampoValidado, digitado: Regra["digitado"], vale: Regra["vale"], mensagem: string): Regra => ({
  campo,
  digitado,
  vale,
  mensagem,
});

const REGRAS: Regra[] = [
  regra("quantidade", (venda) => venda.opcionais.quantidade, quantidadeValida, ERRO_QUANTIDADE),
  regra("seletivoQuantidade", (venda) => venda.opcionais.seletivoQuantidade, quantidadeValida, ERRO_QUANTIDADE),
  regra("macos", (venda) => venda.opcionais.macos, quantidadePositiva, ERRO_QUANTIDADE),
  regra("seletivoBase", (venda) => venda.opcionais.seletivoBase, dinheiroValido, ERRO_DINHEIRO),
  regra("seletivoInformado", (venda) => venda.opcionais.seletivoInformado, dinheiroValido, ERRO_DINHEIRO),
  regra("seletivoAdRem", (venda) => venda.opcionais.seletivoAdRem, taxaValida, ERRO_POR_UNIDADE),
  regra("taxaSeletivo", (venda, ano) => venda.taxaSeletivo[ano], taxaValida, ERRO_PERCENTUAL),
  regra("cbs", (venda, ano) => venda.nominais[ano]?.cbs, taxaValida, ERRO_PERCENTUAL),
  regra("ibsEstadual", (venda, ano) => venda.nominais[ano]?.ibsEstadual, taxaValida, ERRO_PERCENTUAL),
  regra("ibsMunicipal", (venda, ano) => venda.nominais[ano]?.ibsMunicipal, taxaValida, ERRO_PERCENTUAL),
];

export function validar(venda: Venda, ano: number): Erros {
  const erros = new Map<CampoValidado, string>();
  for (const { campo, digitado, vale, mensagem } of REGRAS) {
    const texto = digitado(venda, ano);
    if (texto?.trim() && !vale(texto)) erros.set(campo, mensagem);
  }
  return erros;
}

export const erroDaTaxa = (digitada: string): string => (digitada && !taxaValida(digitada) ? ERRO_PERCENTUAL : "");
