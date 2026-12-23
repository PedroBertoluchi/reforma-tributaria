import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const [destino] = process.argv.slice(2)
if (!destino) throw new Error('informe a pasta de destino')
const repositorio = 'PedroBertoluchi/reforma-tributaria'
const endereco = 'https://pedrobertoluchi.github.io/reforma-tributaria/nuget/'
const forma = /^(Bertoluchi\.ReformaTributaria(?:\.Blazor)?)\.(\d+\.\d+\.\d+)\.nupkg$/
const chave = process.env.GH_TOKEN ? { authorization: `Bearer ${process.env.GH_TOKEN}` } : {}

async function buscar(url, headers = {}) {
  const resposta = await fetch(url, { headers })
  if (!resposta.ok) throw new Error(`${resposta.status} em ${url}`)
  return resposta
}

const publicacoes = []
for (let pagina = 1; ; pagina++) {
  const lote = await (await buscar(`https://api.github.com/repos/${repositorio}/releases?per_page=100&page=${pagina}`, chave)).json()
  publicacoes.push(...lote.filter(p => !p.draft))
  if (lote.length < 100) break
}

const versoes = new Map()
for (const { tag_name: etiqueta, assets } of publicacoes) {
  const pacotes = assets.filter(a => forma.test(a.name))
  if (!pacotes.length) continue
  const somas = await (await buscar(assets.find(a => a.name === 'SOMAS.txt').browser_download_url)).text()
  for (const { name, browser_download_url: url } of pacotes) {
    const [, nome, versao] = name.match(forma)
    const conteudo = Buffer.from(await (await buscar(url)).arrayBuffer())
    const soma = createHash('sha256').update(conteudo).digest('hex')
    if (!somas.split('\n').some(linha => linha.trim().split(/\s+/).join(' ') === `${soma} ${name}`)) throw new Error(`${name} de ${etiqueta}: soma diferente da publicada`)
    const id = nome.toLowerCase()
    const pasta = join(destino, id, versao)
    mkdirSync(pasta, { recursive: true })
    const arquivo = join(pasta, `${id}.${versao}.nupkg`)
    writeFileSync(arquivo, conteudo)
    writeFileSync(join(pasta, `${id}.nuspec`), execFileSync('unzip', ['-p', arquivo, '*.nuspec']))
    versoes.set(id, [...(versoes.get(id) ?? []), versao])
  }
}

mkdirSync(destino, { recursive: true })
for (const [id, lista] of versoes) {
  const versions = lista.sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))
  writeFileSync(join(destino, id, 'index.json'), JSON.stringify({ versions }))
}
writeFileSync(join(destino, 'index.json'), JSON.stringify({ version: '3.0.0', resources: [{ '@id': endereco, '@type': 'PackageBaseAddress/3.0.0' }] }))
console.log([...versoes].map(([id, lista]) => `${id}: ${lista.join(', ')}`).join('\n'))
