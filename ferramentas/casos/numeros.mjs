export class Numero {
  constructor(texto) {
    this.texto = texto;
  }
}

export const numeroCru = (texto) => new Numero(String(texto));

export function serializar(valor) {
  if (valor instanceof Numero) return valor.texto;
  if (Array.isArray(valor)) return `[${valor.map(serializar).join(",")}]`;
  if (valor && typeof valor === "object") {
    const campos = Object.entries(valor)
      .filter(([, conteudo]) => conteudo !== undefined)
      .map(([campo, conteudo]) => `${JSON.stringify(campo)}:${serializar(conteudo)}`);
    return `{${campos.join(",")}}`;
  }
  return JSON.stringify(valor);
}

export function decimal(unidades, casas) {
  const sinal = unidades < 0 ? "-" : "";
  const digitos = String(Math.abs(unidades)).padStart(casas + 1, "0");
  return casas ? `${sinal}${digitos.slice(0, -casas)}.${digitos.slice(-casas)}` : sinal + digitos;
}
