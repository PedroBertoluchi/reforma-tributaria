import { Decimal } from "../nucleo/decimal.js";
import type { TabelasDoMotor } from "../nucleo/tabelas.js";
import type { GrupoIbsCbs, TributacaoDoItem } from "../tipos.js";
import type { ItemCompleto } from "./classificar.js";
import { COMPRA_GOVERNAMENTAL_ZERADA, consolidarCompraGovernamental } from "./compra-governamental.js";
import { grupoMonofasico } from "./monofasia.js";
import type { ContextoDoCalculo, TributoCalculado } from "./tributo.js";

const { ZERO } = Decimal;

export interface PorTributo<T> {
  cbs: T;
  ibsUf: T;
  ibsMun: T;
}

type IbsCbs = TributacaoDoItem<Decimal>["IBSCBS"];
type Grupo = GrupoIbsCbs<Decimal>;
type Tributos = PorTributo<TributoCalculado | undefined>;

export interface PedidoDeMontagem {
  item: ItemCompleto;
  tributos: Tributos;
  contexto: ContextoDoCalculo;
  memoriaCalculo: IbsCbs["memoriaCalculo"];
}

function tributacaoRegular({ cbs, ibsUf, ibsMun }: Tributos): Grupo["gTribRegular"] {
  const municipal = ibsMun?.regular;
  if (!municipal) return undefined;
  const estadual = ibsUf?.regular;
  const federal = estadual && cbs?.regular;
  return {
    CSTReg: municipal.cst,
    cClassTribReg: municipal.cClassTrib,
    pAliqEfetRegIBSUF: estadual?.aliquota ?? ZERO,
    vTribRegIBSUF: estadual?.devido ?? ZERO,
    pAliqEfetRegIBSMun: municipal.aliquota,
    vTribRegIBSMun: municipal.devido,
    pAliqEfetRegCBS: federal?.aliquota ?? ZERO,
    vTribRegCBS: federal?.devido ?? ZERO,
  };
}

const grupoDoIbsEstadual = (tributo: TributoCalculado | undefined): Grupo["gIBSUF"] =>
  tributo && {
    pIBSUF: tributo.aliquota!,
    gDif: tributo.diferimento,
    gRed: tributo.reducao,
    vIBSUF: tributo.devido,
  };

const grupoDoIbsMunicipal = (tributo: TributoCalculado | undefined): Grupo["gIBSMun"] =>
  tributo && {
    pIBSMun: tributo.aliquota!,
    gDif: tributo.diferimento,
    gRed: tributo.reducao,
    vIBSMun: tributo.devido,
  };

const grupoDaCbs = (tributo: TributoCalculado | undefined): Grupo["gCBS"] =>
  tributo && {
    pCBS: tributo.aliquota!,
    gDif: tributo.diferimento,
    gRed: tributo.reducao,
    vCBS: tributo.devido,
  };

function grupoIbsCbs(
  tabelas: TabelasDoMotor,
  contexto: ContextoDoCalculo,
  tributos: Tributos,
  baseDeCalculo: Decimal,
): Grupo {
  const compra = consolidarCompraGovernamental(tabelas, contexto, tributos, baseDeCalculo);
  const { cbs, ibsUf, ibsMun } = tributos;
  const regular = tributacaoRegular(tributos);
  return {
    vBC: baseDeCalculo,
    gIBSUF: grupoDoIbsEstadual(ibsUf),
    gIBSMun: grupoDoIbsMunicipal(ibsMun),
    vIBS: (ibsUf?.devido ?? ZERO).mais(ibsMun?.devido ?? ZERO),
    gCBS: grupoDaCbs(cbs),
    gTribRegular: regular,
    gTribCompraGov: regular && compra ? COMPRA_GOVERNAMENTAL_ZERADA : compra,
  };
}

export function montarIbsCbs(tabelas: TabelasDoMotor, pedido: PedidoDeMontagem): IbsCbs {
  const { item, tributos, contexto, memoriaCalculo } = pedido;
  const gIBSCBSMono = grupoMonofasico(tributos.cbs?.monofasia, tributos.ibsUf?.monofasia);
  const calculado = tributos.cbs ?? tributos.ibsUf ?? tributos.ibsMun;
  const gIBSCBS = !gIBSCBSMono && calculado ? grupoIbsCbs(tabelas, contexto, tributos, calculado.base) : undefined;
  return { CST: item.cst, cClassTrib: item.cClassTrib, gIBSCBS, gIBSCBSMono, memoriaCalculo };
}
