import type { Json } from "../nucleo/json.js";
import type { Base } from "../nucleo/tabelas.js";
import { catalogoSimples } from "./catalogo.js";
import { totalizar, type Tributos } from "./conta.js";
import { lerOperacao, type Operacao } from "./entrada.js";
import { processar } from "./item.js";
import { prepararAssistido, prepararNaoAssistido, type Preparo } from "./preparo.js";
import { semAusentes } from "./texto.js";
import type { ErroSimples, OperacaoSimplesCalculada, SaidaSimples } from "./tipos.js";

export class RecusaSimples {
  constructor(readonly erros: ErroSimples[]) {}

  corpo(instance: string) {
    return {
      type: "about:blank",
      title: "Erros no processamento do cálculo do Simples Nacional",
      status: 422,
      detail: `O cálculo contém ${this.erros.length} erro(s).`,
      instance,
      errors: this.erros,
    };
  }
}

function montar(entrada: Operacao, { contexto, fonte, avisos }: Preparo): SaidaSimples {
  if (entrada.itens?.some((i) => i.nulo)) {
    throw new TypeError('Cannot invoke "br.gov.serpro.rtc.api.simplesnacional.model.input.ItemSimplesInput.numero()" because "item" is null');
  }
  const processados = (entrada.itens ?? []).map((item, i) => processar(contexto, fonte, item, i));
  const resolucaoAliquotas =
    fonte.tipo === "linha"
      ? {
          fatorR: fonte.linhas.fatorR ?? null,
          indSublimite: fonte.linhas.impedimento,
          itens: processados.flatMap((p) => p.resolucao ?? []),
          avisos,
        }
      : undefined;
  processados.sort((a, b) => a.numero - b.numero);
  const tributos = processados.flatMap((p): Tributos[] => (p.tributos ? [p.tributos] : []));
  const regimeApuracao = contexto.vocabulario === undefined ? undefined : String(contexto.regime["cd"]);
  const doRegime = (v: string | undefined): string | undefined => (regimeApuracao === undefined ? undefined : v);
  const oper = semAusentes<OperacaoSimplesCalculada>({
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
  return semAusentes<SaidaSimples>({ oper, resolucaoAliquotas, objetos: processados.map((p) => p.objeto), total: totalizar(tributos) });
}

const PACOTE = "br.gov.serpro.rtc.api.simplesnacional.";

function rota(metodo: string, tipoCurto: string, assistido: boolean) {
  const tipo = `${PACOTE}model.input.${tipoCurto}`;
  return {
    forma: { nome: tipo, campos: {} },
    simples: true,
    assinatura: `org.springframework.http.ResponseEntity<${PACOTE}model.output.ObservabilidadeSimplesDomain> ${PACOTE}controller.SimplesNacionalController.${metodo}(${tipo})`,
    receber: (json: Json): Operacao => lerOperacao(json, tipo, assistido),
    executar: (nucleo: Base, entrada: Operacao): SaidaSimples | RecusaSimples => {
      const preparar = assistido ? prepararAssistido : prepararNaoAssistido;
      const preparo = preparar(nucleo, catalogoSimples(), entrada);
      return Array.isArray(preparo) ? new RecusaSimples(preparo) : montar(entrada, preparo);
    },
  };
}

export const ROTAS_SIMPLES = {
  "observabilidade/simples-nacional": rota("calcularTributosSimplesNacional", "OperacaoSimplesInput", true),
  "observabilidade/simples-nacional/nao-assistido": rota("calcularTributosSimplesNacionalNaoAssistido", "OperacaoSimplesNaoAssistidaInput", false),
};
