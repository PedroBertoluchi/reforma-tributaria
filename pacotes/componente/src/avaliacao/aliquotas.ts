import type { AliquotaVigente } from "@bertoluchi/reforma-tributaria";
import type { Nominais } from "../motor.js";
import { PRIMEIRO_ANO_DAS_ALIQUOTAS_INFORMADAS } from "../datas.js";
import { decimalBr, lerTaxa } from "../numeros.js";
import type { Cena } from "./cena.js";

export const TRIBUTOS = [
  { chave: "cbs", sigla: "CBS", rotulo: "CBS", complemento: "da CBS" },
  { chave: "ibsEstadual", sigla: "IBSUF", rotulo: "IBS do estado", complemento: "do IBS do estado" },
  { chave: "ibsMunicipal", sigla: "IBSMun", rotulo: "IBS do município", complemento: "do IBS do município" },
] as const;

type Tributo = (typeof TRIBUTOS)[number];

export interface CampoDeAliquota {
  chave: keyof Nominais;
  texto: string;
  oculto: boolean;
}

export interface QuadroDeAliquotas {
  campos: CampoDeAliquota[];
  painel: { visivel: boolean; podeVoltar: boolean; pedido: string } | null;
}

export interface AliquotasDaData {
  quadro: QuadroDeAliquotas;
  vigentes: AliquotaVigente[];
  nominais: Nominais | null;
  faltantes: Tributo[];
  dependeDoLocal: boolean;
  editadas: boolean;
  invalidas: boolean;
}

interface Aliquota {
  chave: keyof Nominais;
  rotulo: string;
  oficial: string;
  digitada: string | undefined;
  lida: string | null;
  usada: string;
}

export const chaveDoTributo = (sigla: AliquotaVigente["tributo"]): keyof Nominais =>
  TRIBUTOS.find((tributo) => tributo.sigla === sigla)!.chave;

function aliquotasDigitadas({ venda, ano }: Cena, vigentes: AliquotaVigente[]): Aliquota[] {
  return TRIBUTOS.map(({ chave, rotulo }, posicao) => {
    const vigente = vigentes[posicao]!;
    const oficial = vigente.origem === "indefinida" ? "" : vigente.valor;
    const digitada = venda.nominais[ano]?.[chave];
    const lida = digitada === undefined ? null : lerTaxa(digitada);
    const usada = lida ?? (digitada === undefined ? oficial : "");
    return { chave, rotulo, oficial, digitada, lida, usada };
  });
}

function campoDeAliquota({ venda }: Cena, aliquota: Aliquota): CampoDeAliquota {
  const { chave, oficial, digitada } = aliquota;
  const texto = digitada ?? (oficial ? decimalBr(oficial) : "");
  return { chave, texto, oculto: !venda.completo && oficial !== "" && digitada === undefined };
}

function pedidoDeAliquota(faltantes: Tributo[], ano: number): string {
  if (faltantes.length === TRIBUTOS.length) {
    const semLei = "A lei ainda não fixou os percentuais de " + ano + ".";
    return semLei + " Se o seu contador tem uma estimativa, preencha abaixo.";
  }
  if (!faltantes.length) return "";
  const quais = faltantes.map((tributo) => tributo.rotulo).join(" e ");
  return quais + " de " + ano + " ainda não foi definida. Informe a alíquota que quer testar.";
}

function painelDeAliquotas(cena: Cena, aliquotas: Aliquota[], faltantes: Tributo[]): QuadroDeAliquotas["painel"] {
  const semOficial = aliquotas.some((aliquota) => !aliquota.oficial);
  const comDigitada = aliquotas.some((aliquota) => aliquota.digitada !== undefined);
  return {
    visivel: cena.venda.completo || semOficial || comDigitada,
    podeVoltar: aliquotas.some((aliquota) => aliquota.digitada !== undefined && aliquota.oficial !== ""),
    pedido: pedidoDeAliquota(faltantes, cena.ano),
  };
}

const foiEditada = ({ lida, oficial }: Aliquota): boolean =>
  lida !== null && (!oficial || Number(lida) !== Number(oficial));

export function avaliarAliquotas(cena: Cena, uf: string, municipio: number): AliquotasDaData {
  const { motor, data, ano, erros } = cena;
  const vigentes = motor.aliquotasVigentes(data, uf, municipio);
  const aliquotas = aliquotasDigitadas(cena, vigentes);
  const informaveis = ano >= PRIMEIRO_ANO_DAS_ALIQUOTAS_INFORMADAS;
  const usadas = Object.fromEntries(aliquotas.map((aliquota) => [aliquota.chave, aliquota.usada]));
  const faltantes = TRIBUTOS.filter(({ chave }) => informaveis && !usadas[chave] && !erros.has(chave));
  return {
    quadro: {
      campos: aliquotas.map((aliquota) => campoDeAliquota(cena, aliquota)),
      painel: informaveis ? painelDeAliquotas(cena, aliquotas, faltantes) : null,
    },
    vigentes,
    nominais: informaveis ? (usadas as unknown as Nominais) : null,
    faltantes,
    dependeDoLocal: aliquotas.some((aliquota) => aliquota.chave !== "cbs" && aliquota.lida === null),
    editadas: informaveis && aliquotas.some(foiEditada),
    invalidas: informaveis && aliquotas.some((aliquota) => erros.has(aliquota.chave)),
  };
}
