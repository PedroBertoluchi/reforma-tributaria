import { Decimal } from "../nucleo/decimal.js";
import type { GrupoIbsCbs, GrupoMonofasico, TotalDaOperacao } from "../tipos.js";
import type { Objeto } from "./regime-geral.js";

const { ZERO, somar } = Decimal;

type Total = TotalDaOperacao<Decimal>["tribCalc"];
type TotalDoIbsCbs = Total["IBSCBSTot"];

function totalDoIbsCbs(grupos: GrupoIbsCbs<Decimal>[]): Omit<TotalDoIbsCbs, "gMono"> {
  return {
    vBCIBSCBS: somar(grupos.map((grupo) => grupo.vBC)),
    gIBS: {
      gIBSUF: {
        vDif: somar(grupos.map((grupo) => grupo.gIBSUF?.gDif?.vDif)),
        vDevTrib: ZERO,
        vIBSUF: somar(grupos.map((grupo) => grupo.gIBSUF?.vIBSUF)),
      },
      gIBSMun: {
        vDif: somar(grupos.map((grupo) => grupo.gIBSMun?.gDif?.vDif)),
        vDevTrib: ZERO,
        vIBSMun: somar(grupos.map((grupo) => grupo.gIBSMun?.vIBSMun)),
      },
      vIBS: somar(grupos.map((grupo) => grupo.vIBS)),
      vCredPres: ZERO,
      vCredPresCondSus: ZERO,
    },
    gCBS: {
      vDif: somar(grupos.map((grupo) => grupo.gCBS?.gDif?.vDif)),
      vDevTrib: ZERO,
      vCBS: somar(grupos.map((grupo) => grupo.gCBS?.vCBS)),
      vCredPres: ZERO,
      vCredPresCondSus: ZERO,
    },
  };
}

function totalMonofasico(monofasicos: GrupoMonofasico<Decimal>[]): TotalDoIbsCbs["gMono"] {
  return {
    vIBSMono: somar(monofasicos.map((mono) => mono.gMonoPadrao?.vIBSMono)),
    vCBSMono: somar(monofasicos.map((mono) => mono.gMonoPadrao?.vCBSMono)),
    vIBSMonoReten: somar(monofasicos.map((mono) => mono.gMonoReten?.vIBSMonoReten)),
    vCBSMonoReten: somar(monofasicos.map((mono) => mono.gMonoReten?.vCBSMonoReten)),
    vIBSMonoRet: somar(monofasicos.map((mono) => mono.gMonoRet?.vIBSMonoRet)),
    vCBSMonoRet: somar(monofasicos.map((mono) => mono.gMonoRet?.vCBSMonoRet)),
  };
}

export function totalizar(objetos: Objeto[]): Total {
  const seletivos = objetos.map((objeto) => objeto.tribCalc.IS).filter((seletivo) => seletivo !== undefined);
  const grupos = objetos.map((objeto) => objeto.tribCalc.IBSCBS.gIBSCBS).filter((grupo) => grupo !== undefined);
  const monofasicos = objetos.map((objeto) => objeto.tribCalc.IBSCBS.gIBSCBSMono).filter((mono) => mono !== undefined);
  return {
    ISTot: seletivos.length ? { vIS: somar(seletivos.map((seletivo) => seletivo.vIS)) } : undefined,
    IBSCBSTot: { ...totalDoIbsCbs(grupos), gMono: totalMonofasico(monofasicos) },
  };
}
