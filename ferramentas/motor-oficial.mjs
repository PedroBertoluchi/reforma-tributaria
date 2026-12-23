import { tmpdir } from "node:os";
import { join } from "node:path";

export const trabalho = join(tmpdir(), "rtc-oraculo");
export const pastaFonte = join(trabalho, "fonte");
export const pastaSaida = join(trabalho, "saida");

export const repositorios = [
  {
    nome: "calculadora-rtc-regime-regular",
    url: "https://github.com/ReceitaFederal/calculadora-rtc-regime-regular.git",
  },
  {
    nome: "calculadora-rtc-simples-nacional",
    url: "https://github.com/ReceitaFederal/calculadora-rtc-simples-nacional.git",
  },
];
