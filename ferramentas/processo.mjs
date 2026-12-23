import { spawnSync } from "node:child_process";

export function executar(comando, argumentos, opcoes = {}) {
  const processo = spawnSync(comando, argumentos, {
    encoding: "utf8",
    maxBuffer: 1 << 28,
    windowsHide: true,
    ...opcoes,
  });
  if (processo.error) throw processo.error;
  if (processo.status !== 0) {
    throw new Error(`${comando} ${argumentos.join(" ")} falhou (${processo.status})\n${processo.stderr ?? ""}`);
  }
  return (processo.stdout ?? "").trim();
}
