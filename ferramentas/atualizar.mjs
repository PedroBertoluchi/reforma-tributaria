import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { baixarOficial } from './baixar-oficial.mjs'
import { comparar, pastaSaida, trabalho } from './comum.mjs'
import { exportarDados } from './exportar-dados.mjs'
import { gerarVetores } from './gerar-vetores.mjs'
import { derrubarOraculo, subirOraculo } from './oraculo.mjs'

function testesOficiais() {
  const logs = readdirSync(pastaSaida).filter(f => f.startsWith('testes-') && f.endsWith('.log')).sort(comparar)
  if (logs.length !== 2) throw new Error(`esperados 2 registros de teste, encontrados ${logs.length}`)
  return logs.map(arquivo => {
    const texto = readFileSync(join(pastaSaida, arquivo), 'utf8')
    const total = [...texto.matchAll(/Tests run: (\d+), Failures: (\d+), Errors: (\d+), Skipped: (\d+)\r?$/gm)].at(-1)
    if (!total) throw new Error(`sem resumo de testes em ${arquivo}`)
    const [, executados, falhas, erros, pulados] = total.map(Number)
    console.log(`testes oficiais ${arquivo}: executados ${executados}, falhas ${falhas}, erros ${erros}, pulados ${pulados}`)
    return falhas + erros
  }).reduce((a, b) => a + b, 0)
}

function derrubar() {
  try {
    derrubarOraculo()
  } catch (erro) {
    if (!/No such container/i.test(erro.message)) throw erro
  }
}

baixarOficial()
derrubar()
try {
  await subirOraculo()
  if (testesOficiais()) throw new Error('os testes oficiais falharam')
  exportarDados()
  await gerarVetores()
} finally {
  derrubar()
}

const { semSucesso, tipos, ...resumo } = JSON.parse(readFileSync(join(trabalho, 'resumo-vetores.json'), 'utf8'))
console.log(JSON.stringify(resumo))
for (const [tipo, t] of Object.entries(tipos)) console.log(`${tipo}: ${t.casos} casos, ${t.ok} com 200, ${t.erro} com erro`)
console.log(`cClassTrib vigentes sem caso 200: ${semSucesso.length}`)
for (const x of semSucesso) console.log(`${x.cClassTrib}: ${x.motivo}`)
