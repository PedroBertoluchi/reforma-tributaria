import { nomeDaVenda, type Periodo } from "../estado.js";
import { ANO_DO_IBS_POR_LOCAL, PRIMEIRO_ANO_DA_CBS } from "../datas.js";
import type { Opcao } from "../textos.js";
import type { Cena } from "./cena.js";

export interface QuadroDoFormulario {
  produto: string;
  descricaoOficial: string;
  periodo: Periodo;
  dataOutra: string;
  mostraLocal: boolean;
  uf: string;
  municipios: Opcao[];
  municipio: string;
  completo: boolean;
  ajudaDoValor: string;
}

const ULTIMO_ANO_DO_ICMS_E_DO_ISS = 2032;

function municipiosDaUf({ venda, motor }: Cena): Opcao[] {
  const primeira = { valor: "", rotulo: venda.uf ? "Escolha" : "Escolha o estado antes" };
  const daUf = venda.uf ? motor.municipios(venda.uf) : [];
  return [primeira, ...daUf.map(({ codigo, nome }) => ({ valor: String(codigo), rotulo: nome ?? String(codigo) }))];
}

function ajudaDoValor(ano: number): string {
  const comImpostosAntigos = ano >= PRIMEIRO_ANO_DA_CBS && ano <= ULTIMO_ANO_DO_ICMS_E_DO_ISS;
  const ajuda = "CBS e IBS são somados a esse valor.";
  return comImpostosAntigos ? ajuda + " A conta não inclui ICMS nem ISS." : ajuda;
}

export function quadroDoFormulario(cena: Cena): QuadroDoFormulario {
  const { venda, ano } = cena;
  return {
    produto: venda.item ? nomeDaVenda(venda.item) : "",
    descricaoOficial: venda.item?.descricaoOficial ?? "",
    periodo: venda.periodo,
    dataOutra: venda.dataOutra,
    mostraLocal: ano >= ANO_DO_IBS_POR_LOCAL || venda.completo || venda.informarLocal,
    uf: venda.uf,
    municipios: municipiosDaUf(cena),
    municipio: venda.municipio,
    completo: venda.completo,
    ajudaDoValor: ajudaDoValor(ano),
  };
}
