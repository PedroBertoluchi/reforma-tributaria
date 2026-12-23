import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { raiz } from './comum.mjs'

const semver = /^\d+\.\d+\.\d+$/
const json = ['package.json', 'pacotes/typescript/package.json', 'pacotes/componente/package.json', 'pacotes/react/package.json', 'site/package.json']
const nossos = ['@bertoluchi/reforma-tributaria', '@bertoluchi/reforma-tributaria-componente']
const textos = [
  ['pacotes/dotnet/Directory.Build.props', /(<Version>)[^<]+(<\/Version>)/],
  ['pacotes/rust/Cargo.toml', /(^version = ")[^"]+(")/m],
  ['pacotes/rust/Cargo.lock', /(name = "reforma-tributaria"\r?\nversion = ")[^"]+(")/],
]
const guias = [
  'README.md',
  'site/dados/instalacao.json',
  'pacotes/typescript/README.md',
  'pacotes/componente/README.md',
  'pacotes/react/README.md',
  'pacotes/rust/README.md',
  'pacotes/dotnet/README.md',
  'pacotes/dotnet/src/Bertoluchi.ReformaTributaria.Blazor/README.md',
]
const citada = /((?:releases\/download\/v|reforma-tributaria(?:-componente|-react)?-|ReformaTributaria(?:\.Blazor)?\.|tag\s*=\s*\\?"v|--tag\s+v|--version\s+|Version=\\?"))(\d+\.\d+\.\d+)(?!\d)/g
const grupos = ['dependencies', 'devDependencies']
const ler = caminho => readFileSync(join(raiz, caminho), 'utf8')
const gravar = (caminho, texto) => writeFileSync(join(raiz, caminho), texto)
const atual = JSON.parse(ler('package.json')).version

const trocarNossos = (pacote, versao) => {
  for (const grupo of grupos) for (const nome of nossos) if (pacote[grupo]?.[nome]) pacote[grupo][nome] = versao
}
const nossosDiferentes = pacote => grupos.some(grupo => nossos.some(nome => pacote[grupo]?.[nome] && pacote[grupo][nome] !== atual))

function aplicar(versao) {
  if (!semver.test(versao)) throw new Error(`versão inválida: ${versao}`)
  for (const caminho of json) {
    const pacote = JSON.parse(ler(caminho))
    pacote.version = versao
    trocarNossos(pacote, versao)
    gravar(caminho, JSON.stringify(pacote, null, 2) + '\n')
  }
  const trava = JSON.parse(ler('package-lock.json'))
  trava.version = versao
  for (const [caminho, pacote] of Object.entries(trava.packages)) {
    if (caminho !== '' && !json.includes(`${caminho}/package.json`)) continue
    pacote.version = versao
    trocarNossos(pacote, versao)
  }
  gravar('package-lock.json', JSON.stringify(trava, null, 2) + '\n')
  for (const [caminho, regra] of textos) {
    const texto = ler(caminho)
    if (!regra.test(texto)) throw new Error(`versão não encontrada em ${caminho}`)
    gravar(caminho, texto.replace(regra, (_, antes, depois) => antes + versao + depois))
  }
  for (const caminho of guias) gravar(caminho, ler(caminho).replace(citada, (_, antes) => antes + versao))
}

function conferir() {
  const trava = JSON.parse(ler('package-lock.json')).packages
  const daTrava = json.map(caminho => caminho.replace(/\/?package\.json$/, '')).filter(caminho => trava[caminho]?.version !== atual || nossosDiferentes(trava[caminho]))
  const diferentes = [
    ...json.filter(caminho => {
      const pacote = JSON.parse(ler(caminho))
      return pacote.version !== atual || nossosDiferentes(pacote)
    }),
    ...daTrava.map(caminho => `package-lock.json (${caminho || 'raiz'})`),
    ...guias.filter(caminho => [...ler(caminho).matchAll(citada)].some(([, , versao]) => versao !== atual)),
    ...textos.filter(([caminho, regra]) => ler(caminho).match(regra)?.[0].includes(atual) !== true).map(([caminho]) => caminho),
  ]
  if (diferentes.length) throw new Error(`versão diferente de ${atual} em ${diferentes.join(', ')}`)
}

const [acao, informada] = process.argv.slice(2)
if (acao === 'subir') {
  const [maior, menor, correcao] = atual.split('.').map(Number)
  const nova = informada ?? `${maior}.${menor}.${correcao + 1}`
  aplicar(nova)
  console.log(nova)
} else if (acao === 'conferir') {
  conferir()
  console.log(atual)
} else {
  console.log(atual)
}
