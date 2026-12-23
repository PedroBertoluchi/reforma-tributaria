import { COBRANCA, SELETIVO } from "../gerado/complementos.js";
import { exigirData } from "./datas.js";

export interface FonteDoComplemento {
  titulo: string;
  data: string;
  url: string;
  trecho?: string;
}

export interface Cobranca {
  inicio: string;
  situacao: "provisoria" | "confirmada";
  texto: string;
  antes: string;
  fonte: FonteDoComplemento;
}

export interface VarianteDoSeletivo {
  condicao: string;
  adValorem: string;
  adRem: string | null;
  unidade?: string | null;
  conta: string;
  fim?: string;
}

export interface AliquotaDoSeletivo {
  adValorem: string;
  adRem: string | null;
  unidade: string | null;
  variantes: VarianteDoSeletivo[];
  condicao: string | null;
  fonte: FonteDoComplemento;
}

export interface SemPercentualFixo {
  origem: "semPercentualFixo";
  texto: string;
  fonte: FonteDoComplemento;
}

interface Vigencia {
  excecoes: string[];
  inicio: string;
  fim: string | null;
  fonte: FonteDoComplemento;
}

interface Linha extends Vigencia {
  ncm?: string;
  nbs?: string;
  adValorem: string;
  adRem: string | null;
  unidade: string | null;
  condicao?: string;
  variantes?: VarianteDoSeletivo[];
}

interface LinhaSemPercentual extends Vigencia {
  ncm: string[];
  texto: string;
}

interface Dados {
  linhas: Linha[];
  semPercentualFixo: LinhaSemPercentual[];
}

let dados: Dados | undefined;

export const cobranca = (): Cobranca => JSON.parse(COBRANCA) as Cobranca;

export function aliquotaDoSeletivo(codigo: string, data: string): AliquotaDoSeletivo | SemPercentualFixo | null {
  exigirData(data);
  const limpo = typeof codigo === "string" && codigo.length <= 20 ? codigo.replace(/[.\s]/g, "") : "";
  if (!/^\d{2,9}$/.test(limpo)) return null;
  const nomenclatura = limpo.length === 9 ? "nbs" : "ncm";
  dados ??= JSON.parse(SELETIVO) as Dados;
  const casa = (prefixo: string, l: Vigencia) =>
    limpo.startsWith(prefixo) && l.inicio <= data && (l.fim === null || data <= l.fim) && !l.excecoes.some((e) => limpo.startsWith(e));
  let tamanho = 0;
  let achado: AliquotaDoSeletivo | SemPercentualFixo | null = null;
  for (const l of dados.linhas) {
    const prefixo = l[nomenclatura];
    if (prefixo === undefined || prefixo.length <= tamanho || !casa(prefixo, l)) continue;
    tamanho = prefixo.length;
    achado = {
      adValorem: l.adValorem,
      adRem: l.adRem,
      unidade: l.unidade,
      variantes: (l.variantes ?? []).filter((v) => v.fim === undefined || data <= v.fim),
      condicao: l.condicao ?? null,
      fonte: l.fonte,
    };
  }
  if (nomenclatura === "ncm")
    for (const l of dados.semPercentualFixo)
      for (const prefixo of l.ncm) {
        if (prefixo.length <= tamanho || !casa(prefixo, l)) continue;
        tamanho = prefixo.length;
        achado = { origem: "semPercentualFixo", texto: l.texto, fonte: l.fonte };
      }
  return achado;
}
