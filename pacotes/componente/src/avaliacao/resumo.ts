import type { TotalDaOperacao } from "@bertoluchi/reforma-tributaria";
import { percentualDe, somar } from "../numeros.js";
import type { DetalheCalculo, Resumo } from "../tipos-publicos.js";

export const resumoVazio = (): Resumo => ({
  total: "",
  percentual: "",
  cbs: "",
  ibsEstado: "",
  ibsMunicipio: "",
  seletivo: "",
  simulacao: false,
});

export const semCalculo = (): DetalheCalculo => ({ entrada: null, saida: null, resumo: resumoVazio() });

export function resumir(saida: unknown, base: string, simulacao: boolean): Resumo {
  const totais = (saida as { total?: Partial<TotalDaOperacao> } | null | undefined)?.total?.tribCalc;
  const grupo = totais?.IBSCBSTot;
  const mono = grupo?.gMono;
  const cbs = somar(grupo?.gCBS?.vCBS ?? "0", mono?.vCBSMono ?? "0", mono?.vCBSMonoReten ?? "0");
  const ibsEstado = somar(grupo?.gIBS?.gIBSUF?.vIBSUF ?? "0", mono?.vIBSMono ?? "0", mono?.vIBSMonoReten ?? "0");
  const ibsMunicipio = somar(grupo?.gIBS?.gIBSMun?.vIBSMun ?? "0");
  const seletivo = somar(totais?.ISTot?.vIS ?? "0");
  const total = somar(cbs, ibsEstado, ibsMunicipio, seletivo);
  return { total, percentual: percentualDe(total, base), cbs, ibsEstado, ibsMunicipio, seletivo, simulacao };
}
