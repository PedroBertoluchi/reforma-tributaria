export function entradasCruas(texto) {
  const saida = [];
  const marca = /"entrada"\s*:\s*/g;
  while (marca.exec(texto)) {
    let i = marca.lastIndex;
    const inicio = i;
    let nivel = 0;
    let cadeia = false;
    for (; i < texto.length; i++) {
      const c = texto[i];
      if (cadeia) {
        if (c === "\\") i++;
        else if (c === '"') cadeia = false;
      } else if (c === '"') cadeia = true;
      else if (c === "{" || c === "[") nivel++;
      else if (c === "}" || c === "]") nivel--;
      if (!cadeia && nivel === 0 && /^\s*,\s*"status"/.test(texto.slice(i + 1, i + 20))) break;
    }
    saida.push(texto.slice(inicio, i + 1));
    marca.lastIndex = i + 1;
  }
  return saida;
}

export function comparavel(corpo) {
  if (corpo?.title !== "Campos inválidos.") return JSON.stringify(corpo);
  return JSON.stringify({
    ...corpo,
    detail: corpo.detail
      .replace(/\] $/, "")
      .split(/\] (?=\[)/)
      .sort(),
  });
}
