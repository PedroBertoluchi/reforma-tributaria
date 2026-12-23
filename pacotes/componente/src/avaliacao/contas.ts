import type { Roc, TributacaoDoItem } from "@bertoluchi/reforma-tributaria";
import type { Pedido } from "../motor.js";
import { decimalBr, moedaBr, percentualBr, somar } from "../numeros.js";
import { paragrafo, porItem, type LinhaDaMemoria } from "./memoria.js";

const LEI_DA_REFORMA = "LC 214/2025";
const ARTIGO_NA_MEMORIA = /enquadramento legal em (.+?), tributada/;
const UNIDADE_DO_MACO = "VN";

type Seletivo = NonNullable<TributacaoDoItem["IS"]>;
type Grupo = NonNullable<TributacaoDoItem["IBSCBS"]["gIBSCBS"]>;
type Tributo = NonNullable<Grupo["gCBS"] | Grupo["gIBSUF"] | Grupo["gIBSMun"]>;

function taxaDoSeletivo({ pIS, pISEspec, adRemIS, uTrib, qTrib }: Seletivo): string {
  const sobreOValor = pIS === undefined ? "" : " " + percentualBr(pIS);
  const porUnidade = pISEspec ?? adRemIS;
  if (!porUnidade || !Number(porUnidade)) return sobreOValor;
  const unidade = uTrib === UNIDADE_DO_MACO ? "maço" : "unidade";
  const quantidade = qTrib === undefined ? "" : " (" + decimalBr(qTrib) + " nesta venda)";
  return sobreOValor + " mais " + moedaBr(porUnidade) + " por " + unidade + quantidade;
}

function contaDoSeletivo(valor: string, seletivo: Seletivo, base: string | undefined): string {
  const imposto = "Imposto Seletivo" + taxaDoSeletivo(seletivo);
  const devido = seletivo.vIS ?? "0";
  if (base === undefined || somar(valor, devido) !== somar(base)) return imposto + ": " + moedaBr(devido);
  return "Venda " + moedaBr(valor) + " + " + imposto + " (" + moedaBr(devido) + ") = " + moedaBr(base);
}

function contaDoTributo(nome: string, nominal: string, tributo: Tributo, base: string, imposto: string): string {
  const { gRed, gDif } = tributo;
  const efetiva = gRed ? percentualBr(gRed.pAliqEfet) : "";
  const reducao = gRed ? percentualBr(nominal) + " menos " + percentualBr(gRed.pRedAliq) + " = " + efetiva + "; " : "";
  const adiado = gDif ? ", com " + percentualBr(gDif.pDif) + " adiado" : "";
  const aplicada = efetiva || percentualBr(nominal);
  return nome + ": " + reducao + aplicada + " de " + moedaBr(base) + adiado + " = " + moedaBr(imposto);
}

function contasDosTributos({ vBC, gCBS, gIBSUF, gIBSMun }: Grupo): string[] {
  return [
    contaDoTributo("CBS", gCBS!.pCBS, gCBS!, vBC, gCBS!.vCBS),
    contaDoTributo("IBS do estado", gIBSUF!.pIBSUF, gIBSUF!, vBC, gIBSUF!.vIBSUF),
    contaDoTributo("IBS do município", gIBSMun!.pIBSMun, gIBSMun!, vBC, gIBSMun!.vIBSMun),
  ];
}

function contasSemAliquota({ gIBSCBSMono }: TributacaoDoItem["IBSCBS"]): string[] {
  if (!gIBSCBSMono) return ["CBS e IBS: R$ 0,00 neste tratamento."];
  const { vTotCBSMonoItem, vTotIBSMonoItem } = gIBSCBSMono;
  return ["CBS: " + moedaBr(vTotCBSMonoItem), "IBS: " + moedaBr(vTotIBSMonoItem)];
}

function contasDoItem({ tribCalc }: Roc["objetos"][number], pedido: Pedido): LinhaDaMemoria[] {
  const { IS, IBSCBS } = tribCalc;
  const grupo = IBSCBS.gIBSCBS;
  const doSeletivo = IS ? [contaDoSeletivo(pedido.valor, IS, grupo?.vBC)] : [];
  const dosTributos = grupo?.gCBS ? contasDosTributos(grupo) : contasSemAliquota(IBSCBS);
  return [...doSeletivo, ...dosTributos].map(paragrafo);
}

function baseLegal({ objetos }: Roc): LinhaDaMemoria[] {
  const memorias = objetos.flatMap(({ tribCalc: { IBSCBS, IS } }) => [
    ...Object.values(IBSCBS.memoriaCalculo ?? {}),
    IS?.memoriaCalculo,
  ]);
  const artigos = memorias.flatMap((memoria) => ARTIGO_NA_MEMORIA.exec(memoria ?? "")?.[1] ?? []);
  if (!artigos.length) return [];
  const citados = new Set([LEI_DA_REFORMA, ...artigos]);
  return [paragrafo("Base legal: " + [...citados].join(", "))];
}

/** A conta em aritmética, só com os números que o motor devolveu. */
export function contasPassoAPasso(saida: Roc, pedidos: Pedido[]): LinhaDaMemoria[] {
  return [...porItem(saida, pedidos, contasDoItem), ...baseLegal(saida)];
}
