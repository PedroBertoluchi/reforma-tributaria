import { assinaturaJava, PACOTE, type Rota } from "../nucleo/rota.js";
import type { TabelasDoMotor } from "../nucleo/tabelas.js";
import { catalogoSimples } from "./catalogo.js";
import { totalizar, type ParcelasDoItem } from "./conta.js";
import { lerOperacao, type Item, type Operacao } from "./entrada.js";
import { processar, type Processado } from "./item.js";
import { prepararAssistido, prepararNaoAssistido, type ContextoDoSimples, type Preparo } from "./preparo.js";
import { RecusaSimples } from "./recusa.js";
import { semAusentes } from "./texto.js";
import type { OperacaoSimplesCalculada, ResolucaoAliquotas, SaidaSimples } from "./tipos.js";

const PACOTE_DO_SIMPLES = `${PACOTE}simplesnacional.`;

function itensInformados({ itens = [] }: Operacao): Item[] {
  if (itens.includes(null)) {
    const metodo = `${PACOTE_DO_SIMPLES}model.input.ItemSimplesInput.numero()`;
    throw new TypeError(`Cannot invoke "${metodo}" because "item" is null`);
  }
  return itens as Item[];
}

function resolucaoDasAliquotas({ fonte, avisos }: Preparo, processados: Processado[]): ResolucaoAliquotas | undefined {
  if (fonte.tipo !== "linha") return undefined;
  return {
    fatorR: fonte.doContribuinte.fatorR ?? null,
    indSublimite: fonte.doContribuinte.impedimento,
    itens: processados.flatMap((processado) => processado.resolucao ?? []),
    avisos,
  };
}

function operacaoCalculada(entrada: Operacao, contexto: ContextoDoSimples): OperacaoSimplesCalculada {
  const regimeApuracao = contexto.vocabulario === undefined ? undefined : contexto.regime.cd;
  const doRegime = (valor: string | undefined): string | undefined =>
    regimeApuracao === undefined ? undefined : valor;
  return semAusentes<OperacaoSimplesCalculada>({
    data: entrada.data!,
    tpDoc: entrada.tpDoc!,
    CRT: entrada.crt,
    tpRegimeIBSCBS: entrada.tpRegime,
    opSimpNac: doRegime(entrada.opSimpNac),
    regApIBSCBSSN: doRegime(entrada.regApIbsCbs),
    regApTribSN: doRegime(entrada.regApTrib),
    tpEnteGov: entrada.tpEnteGov,
    regimeApuracao,
  });
}

function montar(entrada: Operacao, preparo: Preparo): SaidaSimples {
  const { contexto, fonte } = preparo;
  const processados = itensInformados(entrada).map((item, i) => processar(contexto, fonte, item, i));
  const resolucaoAliquotas = resolucaoDasAliquotas(preparo, processados);
  processados.sort((primeiro, segundo) => primeiro.numero - segundo.numero);
  const parcelas = processados.flatMap((processado): ParcelasDoItem[] =>
    processado.parcelas ? [processado.parcelas] : [],
  );
  return semAusentes<SaidaSimples>({
    oper: operacaoCalculada(entrada, contexto),
    resolucaoAliquotas,
    objetos: processados.map((processado) => processado.objeto),
    total: totalizar(parcelas),
  });
}

function rota(metodo: string, nomeDaEntrada: string, assistido: boolean): Rota {
  const tipo = `${PACOTE_DO_SIMPLES}model.input.${nomeDaEntrada}`;
  const preparar = assistido ? prepararAssistido : prepararNaoAssistido;
  return {
    respondeComoSimples: true,
    assinatura: assinaturaJava(
      `${PACOTE_DO_SIMPLES}model.output.ObservabilidadeSimplesDomain`,
      `${PACOTE_DO_SIMPLES}controller.SimplesNacionalController.${metodo}`,
      tipo,
    ),
    receber: (json) => lerOperacao(json, tipo, assistido),
    executar: (tabelas: TabelasDoMotor, entrada: Operacao): SaidaSimples | RecusaSimples => {
      const preparo = preparar(tabelas, catalogoSimples(), entrada);
      return Array.isArray(preparo) ? new RecusaSimples(preparo) : montar(entrada, preparo);
    },
  };
}

export const ROTAS_SIMPLES: Record<string, Rota> = {
  "observabilidade/simples-nacional": rota("calcularTributosSimplesNacional", "OperacaoSimplesInput", true),
  "observabilidade/simples-nacional/nao-assistido": rota(
    "calcularTributosSimplesNacionalNaoAssistido",
    "OperacaoSimplesNaoAssistidaInput",
    false,
  ),
};
