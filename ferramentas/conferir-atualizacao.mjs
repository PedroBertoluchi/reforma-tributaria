import { lstatSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { executar, raiz, sha256 } from './comum.mjs'

const limiteDeQueda = 0.7
const falhas = []
const listar = pasta => readdirSync(join(raiz, pasta), { withFileTypes: true }).flatMap(item => {
  const caminho = `${pasta}/${item.name}`
  if (item.isDirectory()) return listar(caminho)
  if (!lstatSync(join(raiz, caminho)).isFile()) falhas.push(`${caminho}: não é arquivo comum`)
  return [caminho]
})
const atuais = [...listar('dados'), ...listar('vetores')].sort()
const anteriores = executar('git', ['-C', raiz, 'ls-tree', '-r', '--name-only', 'HEAD', 'dados', 'vetores']).split('\n').filter(Boolean)

for (const caminho of anteriores) if (!atuais.includes(caminho)) falhas.push(`${caminho}: sumiu`)
for (const caminho of atuais) {
  if (!/^(?:dados|vetores\/[a-z-]+)\/[a-z-]+\.json$/.test(caminho)) {
    falhas.push(`${caminho}: nome fora do padrão`)
    continue
  }
  const texto = readFileSync(join(raiz, caminho), 'utf8')
  try {
    JSON.parse(texto)
  } catch {
    falhas.push(`${caminho}: JSON inválido`)
  }
  if (!anteriores.includes(caminho)) continue
  const antes = Number(executar('git', ['-C', raiz, 'cat-file', '-s', `HEAD:${caminho}`]))
  if (Buffer.byteLength(texto) < antes * limiteDeQueda) falhas.push(`${caminho}: encolheu de ${antes} para ${Buffer.byteLength(texto)} bytes`)
}
const { arquivos } = JSON.parse(readFileSync(join(raiz, 'dados', 'versao.json'), 'utf8'))
for (const [caminho, soma] of Object.entries(arquivos)) if (sha256(join(raiz, caminho)) !== soma) falhas.push(`${caminho}: soma diferente da registrada`)
for (const nome of ['linguagem', 'complementos']) {
  if (executar('git', ['-C', raiz, 'status', '--porcelain', '--', `dados/${nome}.json`])) falhas.push(`dados/${nome}.json: a atualização não pode alterar`)
}

if (falhas.length) {
  console.error(falhas.join('\n'))
  process.exit(1)
}
console.log(`${atuais.length} arquivos conferidos`)
