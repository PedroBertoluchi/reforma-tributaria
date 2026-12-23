export function comparar(a, b) {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

export function ordenar(valor) {
  if (Array.isArray(valor)) return valor.map(ordenar);
  if (valor && typeof valor === "object") {
    return Object.fromEntries(
      Object.keys(valor)
        .sort(comparar)
        .map((chave) => [chave, ordenar(valor[chave])]),
    );
  }
  return valor;
}
