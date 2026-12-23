import { copyFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..')
const destino = join(raiz, 'pacotes', 'rust', 'dados')
const conferir = process.argv.includes('--conferir')

mkdirSync(destino, { recursive: true })
const nomes = ['nucleo.json', 'simples.json', 'complementos.json', 'versao.json']
if (/^catalogo\s*=/m.test(readFileSync(join(raiz, 'pacotes', 'rust', 'Cargo.toml'), 'utf8'))) nomes.push('catalogo.json')
const copias = nomes.map(nome => [join(raiz, 'dados', nome), join(destino, nome), nome])
for (const pacote of ['typescript', 'componente', 'react', 'rust']) {
  for (const nome of ['LICENSE', 'AVISOS.md']) copias.push([join(raiz, nome), join(raiz, 'pacotes', pacote, nome), `pacotes/${pacote}/${nome}`])
}
for (const [origem, copia, nome] of copias) {
  if (!conferir) copyFileSync(origem, copia)
  else if (!existsSync(copia) || !readFileSync(origem).equals(readFileSync(copia))) {
    console.error(`copia diferente: ${nome}`)
    process.exitCode = 1
  }
}
