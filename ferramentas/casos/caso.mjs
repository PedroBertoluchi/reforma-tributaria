import { rota } from "./contexto.mjs";

export const casoDaPasta =
  (pasta) =>
  (nome, caminho, ...entradas) => ({ pasta, nome, caminho, entradas });

const casoDoRegimeGeral = casoDaPasta("regime-geral");

export const casoGeral = (nome, ...entradas) => casoDoRegimeGeral(nome, rota.geral, ...entradas);

export const repetir = (vezes, criar) => Array.from({ length: vezes }, (_, i) => criar(i));

export function nomeDaAlteracao(campo, valor) {
  return `${campo} ${valor === undefined ? "ausente" : (valor.texto ?? JSON.stringify(valor))}`;
}

export function operacaoValida(contexto, sorteio) {
  const data = "2027-03-03";
  const item = contexto.item(sorteio, contexto.tributacaoIntegralEm(data), data);
  return contexto.operacao(sorteio, data, [item]);
}
