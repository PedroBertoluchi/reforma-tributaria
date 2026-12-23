import { formaOperacao } from "../calculo/formas.js";
import type { Base } from "../nucleo/tabelas.js";
import { observar, receberObservada, type Observada } from "./calculo.js";

const PACOTE = "br.gov.serpro.rtc.api.";

export const ROTAS_OBSERVABILIDADE = {
  "observabilidade/regime-geral": {
    forma: formaOperacao,
    assinatura: `org.springframework.http.ResponseEntity<${PACOTE}model.roc.ObservabilidadeROCDomain> ${PACOTE}controller.ObservabilidadeController.calcularTributosObservabilidade(${PACOTE}model.input.OperacaoInput)`,
    receber: receberObservada,
    executar: (b: Base, entrada: Observada) => observar(b, entrada),
  },
};
