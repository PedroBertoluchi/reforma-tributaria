import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

export const raiz = resolve(dirname(fileURLToPath(import.meta.url)), '..')
export const trabalho = resolve(process.env.RTC_TRABALHO ?? join(tmpdir(), 'rtc-oraculo'))
export const pastaFonte = join(trabalho, 'fonte')
export const pastaSaida = join(trabalho, 'saida')

export const repositorios = [
  { nome: 'calculadora-rtc-regime-regular', url: 'https://github.com/ReceitaFederal/calculadora-rtc-regime-regular.git' },
  { nome: 'calculadora-rtc-simples-nacional', url: 'https://github.com/ReceitaFederal/calculadora-rtc-simples-nacional.git' }
]

export function executar(comando, argumentos, opcoes = {}) {
  const r = spawnSync(comando, argumentos, { encoding: 'utf8', maxBuffer: 1 << 28, windowsHide: true, ...opcoes })
  if (r.error) throw r.error
  if (r.status !== 0) throw new Error(`${comando} ${argumentos.join(' ')} falhou (${r.status})\n${r.stderr ?? ''}`)
  return (r.stdout ?? '').trim()
}

export function comparar(a, b) {
  return a < b ? -1 : a > b ? 1 : 0
}

export function ordenar(valor) {
  if (Array.isArray(valor)) return valor.map(ordenar)
  if (valor && typeof valor === 'object') {
    return Object.fromEntries(Object.keys(valor).sort(comparar).map(c => [c, ordenar(valor[c])]))
  }
  return valor
}

export function gravar(caminho, texto) {
  mkdirSync(dirname(caminho), { recursive: true })
  writeFileSync(caminho, texto)
}

export function gravarJson(caminho, valor) {
  gravar(caminho, JSON.stringify(ordenar(valor)) + '\n')
}

export function sha256(caminho) {
  return createHash('sha256').update(readFileSync(caminho)).digest('hex')
}
