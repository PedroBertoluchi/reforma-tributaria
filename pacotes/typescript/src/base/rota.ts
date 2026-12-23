import type { Decimal } from "../nucleo/decimal.js";
import { receber, type Forma } from "../nucleo/entrada.js";
import { valorFiscal } from "../nucleo/formato.js";
import { assinaturaJava, PACOTE, type Rota } from "../nucleo/rota.js";
import type { EntradaBaseUnificada, SaidaBaseUnificada } from "../tipos.js";
import { formaCibs, formaIs, formaNfse, formaUnificada } from "./formas.js";
import { calcularCibsMercadorias, calcularIsMercadorias, type Mercadoria } from "./mercadorias.js";
import { calcularNfse, type Nfse } from "./nfse.js";
import { numeroExato } from "./saida.js";
import { calcularUnificada } from "./unificada.js";

type Unificada = EntradaBaseUnificada<Decimal>;

const rota = (forma: Forma, saida: string, metodo: string, executar: Rota["executar"]): Rota => ({
  assinatura: assinaturaJava(
    `${PACOTE}model.output.basecalculo.${saida}`,
    `${PACOTE}controller.BaseCalculoController.${metodo}`,
    forma.nome,
  ),
  receber: (json) => receber(forma, json),
  executar,
});

function unificada(entrada: Unificada): SaidaBaseUnificada {
  const { anoFatoGerador, natureza, tipoDocumento } = entrada;
  const resultado = calcularUnificada(entrada, anoFatoGerador, natureza, tipoDocumento);
  const fiscal = (valor: Decimal) => numeroExato(valorFiscal(valor));
  return {
    avisos: resultado.avisos.sort(),
    baseIS: fiscal(resultado.baseIS),
    baseRG: fiscal(resultado.baseRG),
    baseSN: fiscal(resultado.baseSN),
  };
}

export const ROTAS_BASE: Record<string, Rota> = {
  "base-calculo/base-calculo-unificada": rota(
    formaUnificada,
    "BaseCalculoUnificadaOutput",
    "calcularBaseUnificada",
    (_, entrada: Unificada) => unificada(entrada),
  ),
  "base-calculo/base-calculo-unificada-nfse": rota(
    formaNfse,
    "BaseCalculoUnificadaNfseOutput",
    "calcularBaseUnificadaNfse",
    (_, entrada: Nfse) => calcularNfse(entrada),
  ),
  "base-calculo/is-mercadorias": rota(
    formaIs,
    "BaseCalculoISMercadoriasModel",
    "calcularISMercadorias",
    (_, entrada: Mercadoria) => calcularIsMercadorias(entrada),
  ),
  "base-calculo/cbs-ibs-mercadorias": rota(
    formaCibs,
    "BaseCalculoCibsModel",
    "calcularCibs",
    (_, entrada: Mercadoria) => calcularCibsMercadorias(entrada),
  ),
};
