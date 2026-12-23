import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { baixarOficial } from "./baixar-oficial.mjs";
import { pastaSaida } from "./motor-oficial.mjs";
import { comparar } from "./ordem.mjs";
import { exportarDados } from "./exportar-dados.mjs";
import { gerarVetores } from "./gerar-vetores.mjs";
import { derrubarOraculo, subirOraculo } from "./oraculo.mjs";

function testesOficiais() {
  const logs = readdirSync(pastaSaida)
    .filter((arquivo) => arquivo.startsWith("testes-") && arquivo.endsWith(".log"))
    .sort(comparar);
  if (logs.length !== 2) throw new Error(`esperados 2 registros de teste, encontrados ${logs.length}`);
  return logs
    .map((arquivo) => {
      const texto = readFileSync(join(pastaSaida, arquivo), "utf8");
      const resumos = texto.matchAll(/Tests run: (\d+), Failures: (\d+), Errors: (\d+), Skipped: (\d+)\r?$/gm);
      const ultimo = [...resumos].at(-1);
      if (!ultimo) throw new Error(`sem resumo de testes em ${arquivo}`);
      const [, executados, falhas, erros, pulados] = ultimo.map(Number);
      console.log(
        `testes oficiais ${arquivo}: executados ${executados}, falhas ${falhas}, erros ${erros}, pulados ${pulados}`,
      );
      return falhas + erros;
    })
    .reduce((a, b) => a + b, 0);
}

function derrubar() {
  try {
    derrubarOraculo();
  } catch (erro) {
    if (!/No such container/i.test(erro.message)) throw erro;
  }
}

baixarOficial();
derrubar();
let resumo;
try {
  await subirOraculo();
  if (testesOficiais()) throw new Error("os testes oficiais falharam");
  exportarDados();
  resumo = await gerarVetores();
} finally {
  derrubar();
}

const { semSucesso, tipos, ...totais } = resumo;
console.log(JSON.stringify(totais));
for (const [tipo, contagem] of Object.entries(tipos)) {
  console.log(`${tipo}: ${contagem.casos} casos, ${contagem.ok} com 200, ${contagem.erro} com erro`);
}
console.log(`cClassTrib vigentes sem caso 200: ${semSucesso.length}`);
for (const { cClassTrib, motivo } of semSucesso) console.log(`${cClassTrib}: ${motivo}`);
