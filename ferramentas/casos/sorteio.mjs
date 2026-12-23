import { decimal, numeroCru } from "./numeros.mjs";

export function criarSorteio(semente, bloco) {
  let estado = 2166136261 ^ semente;
  for (const letra of bloco) estado = Math.imul(estado ^ letra.charCodeAt(0), 16777619);
  const proximo = () => {
    estado = (estado + 0x6d2b79f5) | 0;
    let mistura = Math.imul(estado ^ (estado >>> 15), 1 | estado);
    mistura = (mistura + Math.imul(mistura ^ (mistura >>> 7), 61 | mistura)) ^ mistura;
    return ((mistura ^ (mistura >>> 14)) >>> 0) / 4294967296;
  };
  const inteiro = (de, ate) => de + Math.floor(proximo() * (ate - de + 1));
  const um = (lista) => lista[inteiro(0, lista.length - 1)];
  const talvez = (chance) => proximo() < chance;
  return { inteiro, um, talvez };
}

export function dinheiro(sorteio) {
  const faixa = sorteio.um([100, 10000, 100000, 1000000, 100000000, 10000000000]);
  return numeroCru(decimal(sorteio.inteiro(0, faixa), 2));
}

export function aliquota(sorteio, maximo = 30) {
  return numeroCru(decimal(sorteio.inteiro(0, maximo * 10000), 4));
}

const doisDigitos = (numero) => String(numero).padStart(2, "0");

export function dataNoAno(sorteio, ano) {
  return `${ano}-${doisDigitos(sorteio.inteiro(1, 12))}-${doisDigitos(sorteio.inteiro(1, 28))}`;
}

export const dataQualquer = (sorteio) => dataNoAno(sorteio, sorteio.inteiro(2026, 2033));
