import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { raiz } from '../comum.mjs'

export class Numero {
  constructor(texto) {
    this.texto = texto
  }
}

export const n = texto => new Numero(String(texto))

export function serializar(v) {
  if (v instanceof Numero) return v.texto
  if (Array.isArray(v)) return `[${v.map(serializar).join(',')}]`
  if (v && typeof v === 'object') {
    return `{${Object.entries(v).filter(([, x]) => x !== undefined).map(([c, x]) => `${JSON.stringify(c)}:${serializar(x)}`).join(',')}}`
  }
  return JSON.stringify(v)
}

export function sorteio(semente, bloco) {
  let estado = 2166136261 ^ semente
  for (const letra of bloco) estado = Math.imul(estado ^ letra.charCodeAt(0), 16777619)
  const proximo = () => {
    estado = (estado + 0x6D2B79F5) | 0
    let x = Math.imul(estado ^ (estado >>> 15), 1 | estado)
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296
  }
  const inteiro = (de, ate) => de + Math.floor(proximo() * (ate - de + 1))
  const um = lista => lista[inteiro(0, lista.length - 1)]
  const talvez = chance => proximo() < chance
  return { inteiro, um, talvez }
}

export function decimal(unidades, casas) {
  const sinal = unidades < 0 ? '-' : ''
  const s = String(Math.abs(unidades)).padStart(casas + 1, '0')
  return casas ? `${sinal}${s.slice(0, -casas)}.${s.slice(-casas)}` : sinal + s
}

export function dinheiro(r) {
  const faixa = r.um([100, 10000, 100000, 1000000, 100000000, 10000000000])
  return n(decimal(r.inteiro(0, faixa), 2))
}

export function aliquota(r, maximo = 30) {
  return n(decimal(r.inteiro(0, maximo * 10000), 4))
}

export function vizinho(data, dias) {
  return new Date(Date.parse(`${data}T00:00:00Z`) + dias * 86400000).toISOString().slice(0, 10)
}

export function carregar() {
  const ler = arquivo => JSON.parse(readFileSync(join(raiz, 'dados', arquivo), 'utf8'))
  const objetos = tabelas => Object.fromEntries(Object.entries(tabelas)
    .map(([nome, t]) => [nome, t.linhas.map(l => Object.fromEntries(t.colunas.map((c, i) => [c, l[i]])))]))
  const nucleo = ler('nucleo.json')
  const simples = ler('simples.json')
  return { t: objetos(nucleo.tabelas), s: objetos(simples.tabelas) }
}

export const vigente = data => linha => (!linha.inicio || linha.inicio <= data) && (!linha.fim || linha.fim >= data)
