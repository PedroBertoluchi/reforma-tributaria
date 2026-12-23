import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { executar, raiz } from './comum.mjs'

const { repositorios } = JSON.parse(readFileSync(join(raiz, 'dados', 'versao.json'), 'utf8'))
const novos = repositorios.filter(({ url, commit }) => {
  const [atual] = executar('git', ['ls-remote', url, 'HEAD']).split(/\s/)
  if (!/^[0-9a-f]{40}$/.test(atual)) throw new Error(`resposta inesperada de ${url}`)
  console.error(`${url} publicado ${atual} nosso ${commit}`)
  return atual !== commit
})
console.log(`mudou=${novos.length ? 'sim' : 'nao'}`)
