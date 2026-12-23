import type { AliquotaVigente } from "@bertoluchi/reforma-tributaria";
import { COBRANCA, DATA_BASE, NOME_BASE, POPULARES, type Popular, type Seletivo } from "../motor.js";
import { dataBr, INICIO_DA_CBS } from "../datas.js";
import { decimalBr, moedaBr, percentualBr } from "../numeros.js";
import { chaveDoTributo } from "./aliquotas.js";
import type { Cena } from "./cena.js";
import type { SeletivoCobrado } from "./seletivo.js";

export interface Fonte {
  titulo: string;
  url: string;
}

export interface Nota {
  texto: string;
  fonte?: Fonte;
}

const ANO_DE_TESTE = 2026;
const DIAS_PARA_BASE_VELHA = 90;
const MILISSEGUNDOS_NO_DIA = 86400000;
const COMBUSTIVEIS = /^(2207|2710|2711|3826)/;
const CLASSIFICACAO_TAXI_E_DEFICIENTE = "200015";
const ALERTA_DE_BENEFICIO =
  "Para táxi e pessoa com deficiência, o Imposto Seletivo também é zero quando o benefício é reconhecido " +
  "(Lei 15.588/2026, art. 20, I): informe 0. Para pessoa com deficiência, CBS e IBS zeram só até R$ 70.000 " +
  "da operação (LC 214/2025, art. 149); esta conta zera o valor todo.";
const ALERTA_DE_COMBUSTIVEL =
  "Se for combustível, esta conta não vale: combustíveis têm regime próprio (LC 214, art. 172).";

export function avisoDoItem(nome: string, codigo: string): string {
  const doCodigo = (popular: Popular) =>
    codigo !== "" && (popular.codigo === codigo || popular.opcoes?.some((opcao) => opcao.codigo === codigo));
  const avisado = POPULARES.find((popular) => popular.aviso && (popular.nome === nome || doCodigo(popular)));
  return avisado?.aviso ?? "";
}

export const ehCombustivelPopular = (codigo: string): boolean =>
  POPULARES.some((popular) => popular.combustivel && popular.codigo === codigo);

export const notaDaCobranca = (): Nota => ({ texto: COBRANCA.texto, fonte: COBRANCA.fonte });

function notasDasAliquotas({ venda, ano }: Cena, vigentes: AliquotaVigente[]): Nota[] {
  const notas: Nota[] = [];
  const vistas = new Set<string>();
  for (const vigente of vigentes) {
    if (vigente.origem !== "complemento" || vistas.has(vigente.fonte.url)) continue;
    if (venda.nominais[ano]?.[chaveDoTributo(vigente.tributo)] !== undefined) continue;
    vistas.add(vigente.fonte.url);
    const deQual = vigente.tributo === "CBS" ? " da CBS: " : " do IBS: ";
    const texto = "Alíquota de " + ano + deQual + vigente.fonte.titulo + ".";
    notas.push({ texto, fonte: vigente.fonte });
  }
  return notas;
}

export function notasDaData(cena: Cena, vigentes: AliquotaVigente[]): Nota[] {
  const { data, ano } = cena;
  const notas: Nota[] = [];
  const [anoDaCobranca = ""] = COBRANCA.inicio.split("-");
  if (data >= COBRANCA.inicio && data.startsWith(anoDaCobranca)) notas.push(notaDaCobranca());
  if (ano === ANO_DE_TESTE) {
    notas.push({ texto: "2026 é ano de teste: CBS 0,9% e IBS 0,1%, sem cobrança para quem cumpre as obrigações." });
  }
  return [...notas, ...notasDasAliquotas(cena, vigentes)];
}

export function notasDoSeletivo(cobrado: SeletivoCobrado, completo: boolean): Nota[] {
  const { semPercentualFixo, daLei, oficial, falta } = cobrado;
  if (falta) return [];
  if (semPercentualFixo) return [{ texto: semPercentualFixo.texto, fonte: semPercentualFixo.fonte }];
  if (oficial || !daLei) return [];
  const condicao = daLei.condicao && !completo ? " " + daLei.condicao : "";
  return [{ texto: "Imposto Seletivo: " + daLei.fonte.titulo + "." + condicao, fonte: daLei.fonte }];
}

function alertaPorMaco(seletivo: Seletivo, cobrado: SeletivoCobrado): string {
  const percentual = percentualBr(seletivo.adValorem ?? cobrado.taxaPadrao);
  const porMaco = moedaBr(seletivo.adRem ?? cobrado.adRemPadrao);
  return (
    "Inclui " +
    percentual +
    " sobre o valor e mais " +
    porMaco +
    " por maço de 20 (" +
    decimalBr(seletivo.quantidade!) +
    " nesta conta)."
  );
}

export function alertasDoSeletivo(seletivo: Seletivo, cobrado: SeletivoCobrado, cClassTrib: string): string[] {
  const alertas: string[] = [];
  if (cobrado.adRemPadrao && cobrado.daLei?.unidade) alertas.push(alertaPorMaco(seletivo, cobrado));
  if (cClassTrib === CLASSIFICACAO_TAXI_E_DEFICIENTE) alertas.push(ALERTA_DE_BENEFICIO);
  return alertas;
}

export const alertasDoCodigo = (codigo: string): string[] => (COMBUSTIVEIS.test(codigo) ? [ALERTA_DE_COMBUSTIVEL] : []);

export function fraseDoSimples(data: string, temSeletivo: boolean): string {
  if (data < INICIO_DA_CBS) return "Em 2026, este teste não vale para quem é do Simples Nacional.";
  const noDas = "No Simples Nacional, CBS e IBS vão dentro da guia do DAS (no MEI, em valor fixo).";
  return noDas + (temSeletivo ? " O Imposto Seletivo é pago à parte." : "");
}

export function resumoDoSimples(data: string, temSeletivo: boolean): string | null {
  if (data < INICIO_DA_CBS) return null;
  const excecao = temSeletivo ? ", menos o Imposto Seletivo." : ".";
  return "No Simples Nacional ou MEI, em regra você não paga esta conta por fora" + excecao;
}

export function notasDoRodape(hoje: string): Nota[] {
  const geradaEm = dataBr(DATA_BASE);
  const base =
    "Regras da Receita de " +
    geradaEm +
    " (base " +
    NOME_BASE +
    "). Cálculo independente, sem vínculo com a Receita Federal, que não substitui o contador.";
  const idade = (Date.parse(hoje) - Date.parse(DATA_BASE)) / MILISSEGUNDOS_NO_DIA;
  if (idade <= DIAS_PARA_BASE_VELHA) return [{ texto: base }];
  return [{ texto: base }, { texto: "Esta base é de " + geradaEm + ". Confira se há versão mais nova." }];
}
