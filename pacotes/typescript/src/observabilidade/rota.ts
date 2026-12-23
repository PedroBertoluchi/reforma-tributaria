import { assinaturaJava, PACOTE, type Rota } from "../nucleo/rota.js";
import { observar, receberObservada, type Observada } from "./calculo.js";

export const ROTAS_OBSERVABILIDADE: Record<string, Rota> = {
  "observabilidade/regime-geral": {
    assinatura: assinaturaJava(
      `${PACOTE}model.roc.ObservabilidadeROCDomain`,
      `${PACOTE}controller.ObservabilidadeController.calcularTributosObservabilidade`,
      `${PACOTE}model.input.OperacaoInput`,
    ),
    receber: receberObservada,
    executar: (tabelas, entrada: Observada) => observar(tabelas, entrada),
  },
};
