export const erros = [];

export function exigir(condicao, mensagem) {
  if (!condicao) erros.push(mensagem);
}

export const preenchido = (valor) => typeof valor === "string" && valor.trim() !== "";
