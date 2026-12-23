import { receber } from "../nucleo/entrada.js";
import { assinaturaJava, PACOTE, type Rota } from "../nucleo/rota.js";
import { calcularPedagio } from "./calculo.js";
import { formaPedagio, type OperacaoPedagio } from "./formas.js";

export const ROTAS_PEDAGIO: Record<string, Rota> = {
  pedagio: {
    assinatura: assinaturaJava(
      `${PACOTE}model.output.pedagio.PedagioOutput`,
      `${PACOTE}controller.PedagioController.calcularTributo`,
      `${PACOTE}model.input.pedagio.PedagioInput`,
    ),
    receber: (json) => receber(formaPedagio, json),
    executar: (tabelas, operacao: OperacaoPedagio) => calcularPedagio(tabelas, operacao),
  },
};
