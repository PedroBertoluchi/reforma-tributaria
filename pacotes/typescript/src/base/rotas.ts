import type { Forma } from "../nucleo/entrada.js";
import { valorFiscal } from "../nucleo/formato.js";
import type { Base } from "../nucleo/tabelas.js";
import { formaCibs, formaIs, formaNfse, formaUnificada, type Componentes } from "./formas.js";
import { calcularCibsMercadorias, calcularIsMercadorias, type Mercadoria } from "./mercadorias.js";
import { calcularNfse, type Nfse } from "./nfse.js";
import { numeroExato } from "./saida.js";
import { calcularUnificada, type Natureza } from "./unificada.js";

type Unificada = Componentes & { anoFatoGerador: number; tipoDocumento: number; natureza: Natureza };

const PACOTE = "br.gov.serpro.rtc.api.";

const rota = (forma: Forma, saida: string, metodo: string, executar: (b: Base, entrada: never) => unknown) => ({
  forma,
  assinatura: `org.springframework.http.ResponseEntity<${PACOTE}model.output.basecalculo.${saida}> ${PACOTE}controller.BaseCalculoController.${metodo}(${forma.nome})`,
  executar,
});

function unificada(e: Unificada) {
  const r = calcularUnificada(e, e.anoFatoGerador, e.natureza, e.tipoDocumento);
  const fiscal = (v: typeof r.baseRG) => numeroExato(valorFiscal(v));
  return { avisos: r.avisos.sort(), baseIS: fiscal(r.baseIS), baseRG: fiscal(r.baseRG), baseSN: fiscal(r.baseSN) };
}

export const ROTAS_BASE = {
  "base-calculo/base-calculo-unificada": rota(formaUnificada, "BaseCalculoUnificadaOutput", "calcularBaseUnificada", (_, e: Unificada) => unificada(e)),
  "base-calculo/base-calculo-unificada-nfse": rota(formaNfse, "BaseCalculoUnificadaNfseOutput", "calcularBaseUnificadaNfse", (_, e: Nfse) => calcularNfse(e)),
  "base-calculo/is-mercadorias": rota(formaIs, "BaseCalculoISMercadoriasModel", "calcularISMercadorias", (_, e: Mercadoria) => calcularIsMercadorias(e)),
  "base-calculo/cbs-ibs-mercadorias": rota(formaCibs, "BaseCalculoCibsModel", "calcularCibs", (_, e: Mercadoria) => calcularCibsMercadorias(e)),
};
