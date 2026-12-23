import { cstDe } from "../calculo/situacoes.js";
import { aceitaCodigo, anexosDoCodigo, prefixosDe, type Nomenclatura } from "../nucleo/anexos.js";
import { erroCampo } from "../nucleo/erros.js";
import { ordinal } from "../nucleo/ordem.js";
import { vigente, type TabelasDoMotor } from "../nucleo/tabelas.js";
import { digitosDoCodigo } from "./codigos.js";
import { exigirData } from "./datas.js";

export type { Nomenclatura };

/** Classificação que a base vincula a um NCM ou NBS, com o prefixo que a alcançou. */
export interface TratamentoDoItem {
  cClassTrib: string;
  cst: string;
  nomenclatura: Nomenclatura;
  prefixo: string;
}

function tratamentosDoCodigo(
  tabelas: TabelasDoMotor,
  tipo: Nomenclatura,
  codigo: string,
  data: string,
): TratamentoDoItem[] {
  const achados = new Map<string, TratamentoDoItem>();
  for (const prefixo of prefixosDe(codigo)) {
    for (const anexo of anexosDoCodigo(tabelas, tipo, prefixo)) {
      if (!vigente(anexo, data)) continue;
      const classificacao = tabelas.um("classificacoes", "id", anexo.classificacao, data);
      if (!classificacao || achados.has(classificacao.codigo)) continue;
      if (!aceitaCodigo(tabelas, tipo, codigo, classificacao.id, data)) continue;
      const cClassTrib = classificacao.codigo;
      const cst = cstDe(tabelas, classificacao);
      achados.set(cClassTrib, { cClassTrib, cst, nomenclatura: tipo, prefixo });
    }
  }
  return [...achados.values()];
}

export function tratamentosDoItem(tabelas: TabelasDoMotor, codigo: string, data: string): TratamentoDoItem[] {
  exigirData(data);
  const digitos = digitosDoCodigo(codigo);
  if (digitos === undefined) throw erroCampo(`Código NCM ou NBS inválido: ${String(codigo).slice(0, 40)}`);
  const tipos = (["ncm", "nbs"] as const).filter((tipo) => tabelas.um(tipo, "codigo", digitos, data) !== undefined);
  if (!tipos.length) {
    throw tabelas.erro(digitos.length === 9 ? "NbsNaoEncontrada" : "NcmNaoEncontrada", digitos, data);
  }
  return tipos
    .flatMap((tipo) => tratamentosDoCodigo(tabelas, tipo, digitos, data))
    .sort(
      (primeiro, segundo) =>
        segundo.prefixo.length - primeiro.prefixo.length || ordinal(primeiro.cClassTrib, segundo.cClassTrib),
    );
}
