import { Decimal } from "../nucleo/decimal.js";
import { aliquotaPublicada, paraFracao, paraPercentual } from "../nucleo/formato.js";
import type { LinhaClassificacao } from "../nucleo/linhas.js";
import type { GrupoMonofasico } from "../tipos.js";
import { COMBUSTIVEL, type SEM_COMBUSTIVEL } from "./escolha-da-aliquota.js";

const { ZERO, UM } = Decimal;
const PROPORCAO_RETIDA = COMBUSTIVEL.pBio.dividir(UM.menos(COMBUSTIVEL.pBio));

type Grupo = GrupoMonofasico<Decimal>;

export interface Etapa {
  quantidade: Decimal;
  aliquota: Decimal;
  valor: Decimal;
}

export interface Monofasia {
  padrao?: Etapa;
  retencao?: Etapa;
  retido?: Etapa;
  diferido?: { percentual: Decimal; valor: Decimal };
}

export interface PedidoDeMonofasia {
  classificacao: LinhaClassificacao;
  quantidade: Decimal;
  aliquota: Decimal | undefined;
  efetiva: Decimal | undefined;
  calculado: Decimal;
  devido: Decimal;
  combustivel: typeof COMBUSTIVEL | typeof SEM_COMBUSTIVEL;
}

function etapaPadrao(pedido: PedidoDeMonofasia): Etapa {
  const { classificacao, quantidade, aliquota, efetiva, calculado, combustivel } = pedido;
  const sobreRetido = classificacao.gMonoRet;
  return {
    quantidade: sobreRetido ? paraFracao(quantidade.vezes(combustivel.variacaoPontoPercentual!)) : quantidade,
    aliquota: aliquotaPublicada((sobreRetido ? efetiva : aliquota)!),
    valor: calculado,
  };
}

export function monofasiaDoTributo(pedido: PedidoDeMonofasia): Monofasia {
  const { classificacao, quantidade, aliquota, efetiva, calculado, devido } = pedido;
  const monofasia: Monofasia = {};
  if (classificacao.gMonoPadrao) monofasia.padrao = etapaPadrao(pedido);
  if (classificacao.gMonoReten) {
    const retida = quantidade.vezes(PROPORCAO_RETIDA);
    monofasia.retencao = { quantidade: retida, aliquota: aliquotaPublicada(efetiva!), valor: devido };
  }
  if (classificacao.gMonoRet) {
    monofasia.retido = { quantidade, aliquota: aliquotaPublicada(aliquota!), valor: devido };
  }
  if (classificacao.gMonoDif) {
    const valor = calculado.menos(devido);
    monofasia.diferido = { percentual: aliquotaPublicada(paraPercentual(valor.dividir(calculado))), valor };
  }
  return monofasia;
}

function grupoPadrao(cbs: Etapa | undefined, ibs: Etapa | undefined): Grupo["gMonoPadrao"] {
  const etapa = ibs ?? cbs;
  return (
    etapa && {
      qBCMono: etapa.quantidade,
      adRemIBS: ibs?.aliquota ?? ZERO,
      adRemCBS: cbs?.aliquota ?? ZERO,
      vIBSMono: ibs?.valor ?? ZERO,
      vCBSMono: cbs?.valor ?? ZERO,
    }
  );
}

function grupoDaRetencao(cbs: Etapa | undefined, ibs: Etapa | undefined): Grupo["gMonoReten"] {
  const etapa = ibs ?? cbs;
  return (
    etapa && {
      qBCMonoReten: etapa.quantidade,
      adRemIBSReten: ibs?.aliquota ?? ZERO,
      vIBSMonoReten: ibs?.valor ?? ZERO,
      adRemCBSReten: cbs?.aliquota ?? ZERO,
      vCBSMonoReten: cbs?.valor ?? ZERO,
    }
  );
}

function grupoDoRetido(cbs: Etapa | undefined, ibs: Etapa | undefined): Grupo["gMonoRet"] {
  const etapa = ibs ?? cbs;
  return (
    etapa && {
      qBCMonoRet: etapa.quantidade,
      adRemIBSRet: ibs?.aliquota ?? ZERO,
      vIBSMonoRet: ibs?.valor ?? ZERO,
      adRemCBSRet: cbs?.aliquota ?? ZERO,
      vCBSMonoRet: cbs?.valor ?? ZERO,
    }
  );
}

function grupoDoDiferimento(cbs: Monofasia["diferido"], ibs: Monofasia["diferido"]): Grupo["gMonoDif"] {
  if (!cbs && !ibs) return undefined;
  return {
    pDifIBS: ibs?.percentual ?? ZERO,
    vIBSMonoDif: ibs?.valor ?? ZERO,
    pDifCBS: cbs?.percentual ?? ZERO,
    vCBSMonoDif: cbs?.valor ?? ZERO,
  };
}

const totalDoItem = (padrao = ZERO, retencao = ZERO, diferido = ZERO): Decimal => padrao.mais(retencao).menos(diferido);

export function grupoMonofasico(cbs: Monofasia | undefined, ibsUf: Monofasia | undefined): Grupo | undefined {
  const gMonoPadrao = grupoPadrao(cbs?.padrao, ibsUf?.padrao);
  const gMonoReten = grupoDaRetencao(cbs?.retencao, ibsUf?.retencao);
  const gMonoRet = grupoDoRetido(cbs?.retido, ibsUf?.retido);
  const gMonoDif = grupoDoDiferimento(cbs?.diferido, ibsUf?.diferido);
  if (!gMonoPadrao && !gMonoReten && !gMonoRet && !gMonoDif) return undefined;
  return {
    gMonoPadrao,
    gMonoReten,
    gMonoRet,
    gMonoDif,
    vTotIBSMonoItem: totalDoItem(gMonoPadrao?.vIBSMono, gMonoReten?.vIBSMonoReten, gMonoDif?.vIBSMonoDif),
    vTotCBSMonoItem: totalDoItem(gMonoPadrao?.vCBSMono, gMonoReten?.vCBSMonoReten, gMonoDif?.vCBSMonoDif),
  };
}
