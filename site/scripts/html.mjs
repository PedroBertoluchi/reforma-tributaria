const ENTIDADES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" };

export const escapar = (texto) => texto.replace(/[&<>"]/g, (caractere) => ENTIDADES[caractere]);

export const dataBr = (iso) => iso.split("-").reverse().join("/");

export const numeroBr = (numero) => numero.toLocaleString("pt-BR");

export function preencher(modelo, valores) {
  return modelo.replace(/\{\{(\w+)\}\}/g, (_, nome) => {
    if (!(nome in valores)) throw new Error("sem valor para " + nome);
    return valores[nome];
  });
}
