/** NCM ou NBS sem pontos e espaços; `undefined` quando passa de 20 caracteres ou não tem de 2 a 9 dígitos. */
export function digitosDoCodigo(codigo: string): string | undefined {
  const texto = String(codigo);
  if (texto.length > 20) return undefined;
  const digitos = texto.replace(/[.\u0000-\u0020\u00a0]/g, "");
  return /^\d{2,9}$/.test(digitos) ? digitos : undefined;
}
