import { existsSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { executar, pastaFonte, repositorios } from './comum.mjs'

export function baixarOficial() {
  const origem = process.env.RTC_ORIGEM
  for (const repositorio of repositorios) {
    const destino = join(pastaFonte, repositorio.nome)
    const url = origem ? join(origem, repositorio.nome) : repositorio.url
    if (existsSync(destino)) rmSync(destino, { recursive: true, force: true })
    executar('git', ['clone', '--quiet', '-c', 'core.autocrlf=false', '-c', 'core.eol=lf', url, destino])
    console.log(`${repositorio.nome} ${executar('git', ['-C', destino, 'log', '-1', '--format=%H %cs'])}`)
  }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) baixarOficial()
