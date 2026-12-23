import { calcularUnificada, type Natureza } from "../base/unificada.js";
import { anoDe } from "../nucleo/calendario.js";
import { Decimal } from "../nucleo/decimal.js";
import { erroGenerico } from "../nucleo/erros.js";
import { moeda } from "../nucleo/formato.js";
import type { TabelasDoMotor } from "../nucleo/tabelas.js";
import type { ItemCompleto } from "./classificar.js";
import { branco } from "./nomenclatura-do-item.js";

export interface PedidoDaBase {
  item: ItemCompleto;
  tpDoc: number | undefined;
  data: string;
}

type Componentes = NonNullable<ItemCompleto["gComponentesBC"]>;

const valorDaMensagem = (valor: Decimal): string => (valor.semZeros().escala <= 2 ? moeda(valor) : valor.textoPlano());

function naturezaDoItem({ ncm, nbs }: ItemCompleto): Natureza | undefined {
  if (branco(ncm) === branco(nbs)) return undefined;
  return branco(ncm) ? "SERVICO" : "BEM";
}

function baseDosComponentes(
  tabelas: TabelasDoMotor,
  componentes: Componentes,
  { item, tpDoc, data }: PedidoDaBase,
): ItemCompleto {
  const resultado = calcularUnificada(componentes, anoDe(data), naturezaDoItem(item), tpDoc);
  const seletivo = item.impostoSeletivo;
  const calculada = seletivo ? resultado.baseIS : resultado.baseRG;
  if (calculada.sinal() < 0) {
    const doTributo = seletivo ? " do Imposto Seletivo" : "";
    throw erroGenerico(`A base de cálculo${doTributo} calculada a partir dos componentes é negativa`);
  }
  const informada = (seletivo ?? item).baseCalculo;
  if (informada && informada.comparar(calculada) !== 0) {
    const [declarada, esperada] = [informada, calculada].map(valorDaMensagem);
    throw tabelas.erro("BaseCalculoComponentesInconsistente", declarada, esperada);
  }
  const baseCalculo = informada ?? calculada;
  return seletivo ? { ...item, impostoSeletivo: { ...seletivo, baseCalculo } } : { ...item, baseCalculo };
}

function baseDoSeletivoEDoItem(tabelas: TabelasDoMotor, item: ItemCompleto): ItemCompleto {
  const seletivo = item.impostoSeletivo;
  if (!seletivo) {
    if (!item.baseCalculo) throw tabelas.erro("BaseCalculoNaoInformada");
    return item;
  }
  const doSeletivo = seletivo.baseCalculo;
  if (!doSeletivo) {
    throw erroGenerico(
      "A base de cálculo do Imposto Seletivo deve ser informada quando o grupo de Imposto Seletivo é informado",
    );
  }
  const { impostoInformado } = seletivo;
  const comImposto = doSeletivo.mais(impostoInformado ?? Decimal.ZERO);
  if (!item.baseCalculo) return { ...item, baseCalculo: comImposto };
  if (impostoInformado) {
    if (item.baseCalculo.comparar(comImposto) !== 0) {
      throw tabelas.erro("BaseCalculoInconsistente", item.baseCalculo, doSeletivo, impostoInformado);
    }
  } else if (item.baseCalculo.comparar(doSeletivo) < 0) {
    throw tabelas.erro("BaseCalculoMenorBaseCalculoImpostoSeletivo", item.baseCalculo, doSeletivo);
  }
  return item;
}

export function completarBaseDeCalculo(tabelas: TabelasDoMotor, pedido: PedidoDaBase): ItemCompleto {
  const componentes = pedido.item.gComponentesBC;
  if (componentes && Object.values(componentes).some((valor) => valor !== undefined)) {
    return baseDosComponentes(tabelas, componentes, pedido);
  }
  return baseDoSeletivoEDoItem(tabelas, pedido.item);
}
