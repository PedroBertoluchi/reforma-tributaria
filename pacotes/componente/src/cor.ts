const PAPEL_CLARO = "#FFFFFF";
const PAPEL_ESCURO = "#171A21";
const CONTRASTE_LEGIVEL = 4.5;

function luminancia(hex: string): number {
  const digitos = hex.length === 4 ? hex.slice(1).replace(/./g, "$&$&") : hex.slice(1);
  const [vermelho, verde, azul] = [0, 2, 4].map((posicao) => {
    const canal = parseInt(digitos.slice(posicao, posicao + 2), 16) / 255;
    return canal <= 0.03928 ? canal / 12.92 : ((canal + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * vermelho + 0.7152 * verde + 0.0722 * azul;
}

export function contraste(primeira: string, segunda: string): number {
  const [clara, escura] = [luminancia(primeira), luminancia(segunda)].sort((a, b) => b - a) as [number, number];
  return (clara + 0.05) / (escura + 0.05);
}

export function cssDaCorDeDestaque(cor: string): string {
  if (!/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(cor)) return "";
  const sobre = (papel: string): string => (contraste(cor, papel) >= CONTRASTE_LEGIVEL ? cor : "var(--tinta)");
  return `:host {
    --caneta: light-dark(${sobre(PAPEL_CLARO)}, ${sobre(PAPEL_ESCURO)});
    --cupom: color-mix(in srgb, ${cor} 18%, #ffffff);
    --cupom-fraca: #3d3f45;
    --cupom-linha: color-mix(in srgb, ${cor} 45%, #ffffff);
  }`;
}
