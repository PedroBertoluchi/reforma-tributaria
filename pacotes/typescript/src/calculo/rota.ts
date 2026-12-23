import { receber } from "../nucleo/entrada.js";
import { assinaturaJava, PACOTE, type Rota } from "../nucleo/rota.js";
import { formaOperacao, type Operacao } from "./formas.js";
import { calcularOperacao } from "./regime-geral.js";

export const ROTAS_REGIME_GERAL: Record<string, Rota> = {
  "regime-geral": {
    assinatura: assinaturaJava(
      `${PACOTE}model.roc.ROCDomain`,
      `${PACOTE}controller.CalculadoraTributoController.calcularTributos`,
      `${PACOTE}model.input.OperacaoInput`,
    ),
    receber: (json) => receber(formaOperacao, json),
    executar: (tabelas, operacao: Operacao) => calcularOperacao(tabelas, operacao),
  },
};
