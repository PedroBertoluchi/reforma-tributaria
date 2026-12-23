import { Decimal } from "../nucleo/decimal.js";
import { erroGenerico } from "../nucleo/erros.js";
import { paraFracao } from "../nucleo/formato.js";
import { TIPO_DE_ALIQUOTA, type LinhaClassificacao } from "../nucleo/linhas.js";
import type { TabelasDoMotor } from "../nucleo/tabelas.js";
import { adValoremServico } from "./ad-valorem-servico.js";
import { adValoremClassificacao, aliquotaPadrao, aliquotaReferencia } from "./aliquotas-do-tributo.js";
import type { ItemCompleto } from "./classificar.js";
import { TRIBUTO } from "./situacoes.js";
import type { ContextoDoCalculo, PedidoDoTributo } from "./tributo.js";

export interface AliquotaEscolhida {
  valor: Decimal | undefined;
  informada: boolean;
  emPercentual: boolean;
  combustivel: boolean;
}

const CLASSIFICACAO_TRATADA_COMO_PADRAO = "510001";

export const COMBUSTIVEL = {
  aliquotaAdRemPrincipal: Decimal.criar(7925n, 4),
  aliquotaAdRemSecundaria: Decimal.criar(1922n, 4),
  variacaoPontoPercentual: Decimal.criar(5n, 0),
  pBio: Decimal.criar(30n, 2),
};

export const SEM_COMBUSTIVEL = {
  aliquotaAdRemPrincipal: undefined,
  aliquotaAdRemSecundaria: undefined,
  variacaoPontoPercentual: undefined,
  pBio: undefined,
};

const SEM_PERCENTUAL: AliquotaEscolhida = {
  valor: undefined,
  informada: false,
  emPercentual: false,
  combustivel: false,
};

function informadaOu(nominal: Decimal | undefined, daBase: () => Decimal): AliquotaEscolhida {
  const valor = nominal ? paraFracao(nominal) : daBase();
  return { valor, informada: nominal !== undefined, emPercentual: true, combustivel: false };
}

function aliquotaInformada(tributo: number, item: ItemCompleto): Decimal | undefined {
  const nominais = item.aliquotasNominais;
  if (tributo === TRIBUTO.CBS) return nominais?.cbs;
  return tributo === TRIBUTO.IBSUF ? nominais?.ibsEstadual : nominais?.ibsMunicipal;
}

function padraoDoEnte(tabelas: TabelasDoMotor, tributo: number, contexto: ContextoDoCalculo): Decimal {
  const ente = {
    codigoUf: tributo === TRIBUTO.IBSUF ? contexto.codigoUf : null,
    municipio: tributo === TRIBUTO.IBSMUN ? contexto.municipio : null,
  };
  return paraFracao(aliquotaPadrao(tabelas, tributo, ente, contexto.data));
}

function referenciaDoTributo(tabelas: TabelasDoMotor, tributo: number, data: string): Decimal {
  const referencia = aliquotaReferencia(tabelas, tributo, data);
  if (!referencia) throw tabelas.erro("AliquotaReferenciaNaoEncontrada", tributo, data);
  return paraFracao(referencia);
}

function daClassificacao(
  tabelas: TabelasDoMotor,
  { tributo, contexto }: PedidoDoTributo,
  classificacao: LinhaClassificacao,
  nome: string,
): Decimal {
  const valor = adValoremClassificacao(tabelas, tributo, classificacao.id, contexto.data);
  if (!valor) throw erroGenerico(`${nome} não encontrada em ${contexto.data}`);
  return paraFracao(valor);
}

function setorial(tabelas: TabelasDoMotor, pedido: PedidoDoTributo, classificacao: LinhaClassificacao): Decimal {
  const { tributo, item, contexto } = pedido;
  const doServico = adValoremServico(tabelas, item.nbs, tributo, classificacao.id, contexto.data);
  if (doServico) return paraFracao(doServico);
  return daClassificacao(tabelas, pedido, classificacao, "Alíquota uniforme setorial");
}

function tipoDesconhecido(tabelas: TabelasDoMotor, tipo: string, { item, classificado }: PedidoDoTributo): Error {
  const regular = classificado.usaTributacaoRegular ? item.tributacaoRegular! : undefined;
  return tabelas.erro("TipoAliquotaDesconhecido", tipo, regular?.cClassTrib ?? null, regular?.cst ?? null);
}

export function escolherAliquota(tabelas: TabelasDoMotor, pedido: PedidoDoTributo): AliquotaEscolhida {
  const { tributo, item, classificado, contexto } = pedido;
  const { classificacao, tratamento } = classificado.calculo;
  const nominal = aliquotaInformada(tributo, item);
  const tipo =
    classificacao.codigo === CLASSIFICACAO_TRATADA_COMO_PADRAO ? TIPO_DE_ALIQUOTA.PADRAO : classificacao.tipoAliquota;
  switch (tipo) {
    case TIPO_DE_ALIQUOTA.PADRAO:
      return informadaOu(nominal, () => padraoDoEnte(tabelas, tributo, contexto));
    case TIPO_DE_ALIQUOTA.REFERENCIA:
      return informadaOu(nominal, () => referenciaDoTributo(tabelas, tributo, contexto.data));
    case TIPO_DE_ALIQUOTA.SETORIAL:
      if (tratamento.possuiMonofasia) return { ...SEM_PERCENTUAL, combustivel: true };
      return informadaOu(nominal, () => setorial(tabelas, pedido, classificacao));
    case TIPO_DE_ALIQUOTA.FIXA:
      return informadaOu(nominal, () => daClassificacao(tabelas, pedido, classificacao, "Alíquota fixa"));
    case TIPO_DE_ALIQUOTA.SEM:
      if (nominal) return informadaOu(nominal, () => Decimal.ZERO);
      return { ...SEM_PERCENTUAL, valor: Decimal.ZERO };
    case TIPO_DE_ALIQUOTA.COMBINADAS:
      return SEM_PERCENTUAL;
    default:
      throw tipoDesconhecido(tabelas, tipo, pedido);
  }
}
