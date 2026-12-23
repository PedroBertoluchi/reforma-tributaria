const DENTES = 32;
const serrilha = (): string => {
  const pontos = ["0 0", "100% 0"];
  for (let i = DENTES; i > 0; i--) pontos.push(`${((i - 0.5) / DENTES) * 100}% 100%`, `${((i - 1) / DENTES) * 100}% 0`);
  return "polygon(" + pontos.join(",") + ")";
};

const VAZIO = ".saida .coluna.aviso:has(>p:only-child)";

export const PELE = `
.raiz{padding:0;max-width:none}
legend{padding:0}
.grade{gap:0;position:relative}
.grade>.coluna:first-child{padding:20px 16px 12px}
.grade>.saida{background:var(--fundo);border-top:1px solid var(--linha);padding:20px 16px;gap:16px}
.rodape{margin:0;padding:12px 16px 16px}
.recibo,${VAZIO}{position:relative;margin-bottom:8px;background:var(--superficie);border:0;border-radius:10px 10px 0 0;padding:20px 16px 16px}
.recibo::after,${VAZIO}::after{content:"";position:absolute;left:0;right:0;top:100%;height:8px;background:var(--superficie);clip-path:${serrilha()}}
.recibo .nota+.nota{margin-top:-6px}
${VAZIO}{gap:20px;padding-bottom:172px}
${VAZIO}::before{content:"";display:block;width:56%;height:40px;border-bottom:2px solid var(--linha)}
${VAZIO}>p::before{content:"";position:absolute;left:16px;right:16px;bottom:132px;height:1px;background:var(--linha);box-shadow:0 36px 0 var(--linha),0 72px 0 var(--linha),0 108px 0 var(--linha)}
${VAZIO}>p{font-size:16px}
@container (min-width:640px){
.grade{grid-template-columns:minmax(0,1fr) minmax(0,1fr)}
.grade::before{content:"";position:absolute;inset:0 0 0 50%;background:var(--fundo);border-left:1px solid var(--linha)}
.grade>.coluna:first-child{position:relative;padding:32px 32px 20px}
.grade>.saida{position:sticky;top:0;background:transparent;border:0;padding:32px}
.recibo,${VAZIO}{padding-inline:24px}
${VAZIO}{padding-bottom:172px}
${VAZIO}>p::before{left:24px;right:24px}
.rodape{padding:12px 32px 16px}
}
@container (min-width:960px){.grade{grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:0}}
@media (forced-colors:active){.recibo,${VAZIO}{border:1px solid CanvasText}.recibo::after,${VAZIO}::after,.grade::before{display:none}}
`;
