import { Decimal } from "../nucleo/decimal.js";
import type { Grupo, Parte } from "./montagem.js";
import type { Objeto } from "./regime-geral.js";

const { ZERO } = Decimal;
const soma = (valores: (Decimal | undefined)[]): Decimal => valores.reduce<Decimal>((t, v) => (v ? t.mais(v) : t), ZERO);

export function totalizar(objetos: Objeto[]): unknown {
  const seletivos = objetos.map((o) => o.tribCalc.IS).filter((s) => s !== undefined);
  const grupos = objetos.map((o) => o.tribCalc.IBSCBS.gIBSCBS).filter((g): g is Grupo => g !== undefined);
  const monos = objetos.map((o) => o.tribCalc.IBSCBS.gIBSCBSMono).filter((m) => m !== undefined);
  const parte = (partes: (Parte | undefined)[], sigla: string): Record<string, Decimal> => ({
    vDif: soma(partes.map((p) => p?.gDif?.vDif)),
    vDevTrib: ZERO,
    ["v" + sigla]: soma(partes.map((p) => p?.devido)),
  });
  return {
    ISTot: seletivos.length ? { vIS: soma(seletivos.map((s) => s.vIS)) } : undefined,
    IBSCBSTot: {
      vBCIBSCBS: soma(grupos.map((g) => g.vBC)),
      gIBS: {
        gIBSUF: parte(grupos.map((g) => g.gIBSUF), "IBSUF"),
        gIBSMun: parte(grupos.map((g) => g.gIBSMun), "IBSMun"),
        vIBS: soma(grupos.map((g) => g.vIBS)),
        vCredPres: ZERO,
        vCredPresCondSus: ZERO,
      },
      gCBS: { ...parte(grupos.map((g) => g.gCBS), "CBS"), vCredPres: ZERO, vCredPresCondSus: ZERO },
      gMono: {
        vIBSMono: soma(monos.map((m) => m.gMonoPadrao?.["vIBSMono"])),
        vCBSMono: soma(monos.map((m) => m.gMonoPadrao?.["vCBSMono"])),
        vIBSMonoReten: soma(monos.map((m) => m.gMonoReten?.["vIBSMonoReten"])),
        vCBSMonoReten: soma(monos.map((m) => m.gMonoReten?.["vCBSMonoReten"])),
        vIBSMonoRet: soma(monos.map((m) => m.gMonoRet?.["vIBSMonoRet"])),
        vCBSMonoRet: soma(monos.map((m) => m.gMonoRet?.["vCBSMonoRet"])),
      },
    },
  };
}
