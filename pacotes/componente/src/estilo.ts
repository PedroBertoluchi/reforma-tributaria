const CLARO = "--fundo:#F6F5F1;--superficie:#FFFFFF;--texto:#17211F;--suave:#4C5956;--borda:#77827E;--linha:#DDE1DD;--destaque:#0A6655;--sobre-destaque:#FFFFFF;--realce:#E4F0EC;--aviso:#714500;--aviso-fundo:#FFF2D4;--erro:#9B261D;--erro-fundo:#FCEAE7;--elo:var(--destaque);color-scheme:light";
const ESCURO = "--fundo:#0F1413;--superficie:#18201E;--texto:#E9F0ED;--suave:#A8B5B1;--borda:#6B7A76;--linha:#2A3431;--destaque:#62CFB5;--sobre-destaque:#052019;--realce:#17302A;--aviso:#F2C66B;--aviso-fundo:#2D2410;--erro:#FFA095;--erro-fundo:#34191A;--elo:var(--destaque);color-scheme:dark";

export function corDoAnfitriao(cor: string, sobre: string, legivelClaro: boolean, legivelEscuro: boolean): string {
  const regra = (seletor: string, legivel: boolean) => seletor + "{--destaque:" + cor + ";--sobre-destaque:" + sobre + (legivel ? "" : ";--elo:var(--texto)") + "}";
  return regra(":host", legivelClaro) + "@media (prefers-color-scheme:dark){" + regra(':host(:not([tema="claro"]))', legivelEscuro) + "}" + regra(':host([tema="escuro"])', legivelEscuro);
}

export const ESTILO = `
:host{${CLARO};display:block;container-type:inline-size;background:var(--fundo);color:var(--texto);font:16px/1.45 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;text-align:left;letter-spacing:normal;text-transform:none}
@media (prefers-color-scheme:dark){:host(:not([tema="claro"])){${ESCURO}}}
:host([tema="escuro"]){${ESCURO}}
:host([hidden]){display:none}
*,*::before,*::after{box-sizing:border-box}
[hidden]{display:none!important}
.raiz{padding:16px;max-width:1040px;margin:0 auto}
.grade{display:grid;gap:24px;grid-template-columns:minmax(0,1fr)}
.coluna{display:flex;flex-direction:column;gap:16px;min-width:0}
@container (min-width:640px){.raiz{padding:24px}.grade{grid-template-columns:minmax(0,5fr) minmax(0,6fr);align-items:start}.saida{position:sticky;top:16px}}
@container (min-width:960px){.grade{grid-template-columns:440px minmax(0,1fr);gap:40px}}
p,h2,h3,ul,ol,dl,dd,fieldset{margin:0;padding:0}
ul{list-style:none}
fieldset{border:0;min-width:0}
.campo{display:flex;flex-direction:column;gap:4px;min-width:0}
label,legend,.rotulo{font-weight:600;font-size:14px}
legend{margin-bottom:4px}
.ajuda,.apoio{font-size:14px;color:var(--suave)}
input,select{width:100%;min-width:0;min-height:44px;padding:8px 12px;font:inherit;color:var(--texto);background:var(--superficie);border:1px solid var(--borda);border-radius:10px}
.busca{min-height:56px;font-size:18px}
.principal{border:2px solid var(--destaque)}
.prefixo{display:flex;align-items:center;background:var(--superficie);border:1px solid var(--borda);border-radius:10px;padding-left:12px}
.prefixo.principal{border:2px solid var(--destaque)}
.prefixo input{border:0;background:transparent}
.prefixo:focus-within{outline:2px solid var(--destaque);outline-offset:2px}
.prefixo input:focus-visible{outline:0}
:focus-visible{outline:2px solid var(--destaque);outline-offset:2px}
button{font:inherit;color:var(--texto);background:var(--superficie);border:1px solid var(--borda);border-radius:10px;min-height:44px;min-width:44px;padding:8px 14px;cursor:pointer;transition:transform .1s cubic-bezier(.16,1,.3,1)}
button:active{transform:scale(.97)}
.quieto{border:0;background:transparent;color:var(--elo);text-decoration:underline;text-underline-offset:3px;padding:8px 0;text-align:left}
.acoes,.seletivo,.aviso,.saida>.bloco{padding-inline:17px}
a{color:var(--elo)}
.linha-botoes{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
.lista{margin-top:4px;border:1px solid var(--borda);border-radius:10px;background:var(--superficie);box-shadow:0 8px 24px rgb(0 0 0/.14);overflow:hidden;animation:surgir .15s cubic-bezier(.16,1,.3,1)}
.opcao{display:flex;gap:12px;align-items:center;justify-content:space-between;padding:8px 12px;min-height:52px;cursor:pointer;border-bottom:1px solid var(--linha)}
.opcao:last-child{border-bottom:0}
.opcao[aria-selected="true"],.opcao:hover{background:var(--realce)}
.opcao>span:first-child{min-width:0;display:flex;flex-direction:column;overflow-wrap:anywhere}
.opcao strong,.opcao .apoio{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden}
.opcao strong{font-weight:600}
.codigo{font-size:14px;color:var(--suave);font-variant-numeric:tabular-nums;white-space:nowrap;text-align:right}
.aviso-lista{padding:12px}
.esqueleto{height:14px;margin:12px;border-radius:4px;background:var(--linha)}
.faixa{background:var(--realce);border-radius:10px;padding:8px 12px;display:flex;flex-wrap:wrap;gap:4px 12px;align-items:center;justify-content:space-between}
.entra{animation:entrar .2s cubic-bezier(.16,1,.3,1)}
.faixa>div{min-width:0;flex:1 1 200px;overflow-wrap:anywhere}
.pergunta{background:var(--realce);border-radius:10px;padding:12px;display:flex;flex-direction:column;gap:8px}
.pergunta button,.lista-escolha button{width:100%;text-align:left;display:flex;flex-direction:column;gap:2px;overflow-wrap:anywhere}
.lista-escolha{display:flex;flex-direction:column;gap:8px}
button[aria-pressed="true"]{border:2px solid var(--destaque)}
.segmentos{display:flex;flex-wrap:wrap;gap:8px}
.segmentos label{position:relative;display:flex;align-items:center;justify-content:center;min-height:44px;padding:8px 10px;border:1px solid var(--borda);border-radius:10px;background:var(--superficie);font-weight:400;white-space:nowrap;cursor:pointer;flex:1 1 auto}
.segmentos label:has(:checked){border-color:var(--destaque);box-shadow:inset 0 0 0 1px var(--destaque);background:var(--realce)}
.segmentos label:has(:focus-visible){outline:2px solid var(--destaque);outline-offset:2px}
.segmentos input{position:absolute;inset:0;width:100%;height:100%;margin:0;padding:0;opacity:0;cursor:pointer}
.duas{display:grid;gap:12px;grid-template-columns:repeat(auto-fit,minmax(min(100%,180px),1fr));align-items:end}
.recibo{background:var(--superficie);border:1px solid var(--linha);border-radius:10px;padding:16px;display:flex;flex-direction:column;gap:12px}
.recibo.entra{animation-duration:.25s}
.total{font-size:clamp(36px,10cqi,48px);font-weight:700;line-height:1.1;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
.cabeca-total{display:flex;flex-wrap:wrap;gap:4px 16px;align-items:baseline;justify-content:space-between}
table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums}
th,td{padding:8px 0;border-top:1px solid var(--linha);text-align:left;font-weight:400;vertical-align:top}
td{text-align:right;padding-left:8px;white-space:nowrap}
tr.forte th,tr.forte td{font-weight:700}
.nota{font-size:14px;color:var(--suave)}
.alerta{background:var(--aviso-fundo);color:var(--aviso);border-radius:10px;padding:8px 12px;font-size:14px}
.alerta .quieto{color:inherit}
.falha{background:var(--erro-fundo);color:var(--erro);border-radius:10px;padding:12px;display:flex;flex-direction:column;gap:8px}
.falha button{color:var(--texto)}
.falha a{color:inherit}
.etiqueta{align-self:flex-start;font-size:14px;font-weight:700;background:var(--aviso-fundo);color:var(--aviso);border-radius:6px;padding:2px 8px}
details>summary{cursor:pointer;min-height:44px;display:flex;align-items:center;color:var(--elo);text-decoration:underline;text-underline-offset:3px}
.memoria{display:flex;flex-direction:column;gap:8px;font-size:14px;overflow-wrap:anywhere}
.bloco{border-top:1px solid var(--linha);padding-top:16px;display:flex;flex-direction:column;gap:12px}
.erro{font-size:14px;color:var(--erro)}
[aria-invalid="true"]{border-color:var(--erro)}
.itens-recibo{display:flex;flex-direction:column;gap:8px;padding-inline:17px}
.linha-item{display:flex;flex-direction:column;gap:4px;border-bottom:1px solid var(--linha);padding-block:4px}
.linha-item>div:first-child{display:flex;gap:8px;align-items:center;justify-content:space-between}
.linha-item>div:first-child>span:first-child{margin-right:auto;min-width:0;overflow-wrap:anywhere}
h2{font-size:16px}
.cartao{border:1px solid var(--linha);border-radius:10px;padding:0 12px;background:var(--superficie)}
.cartao summary{color:var(--texto);text-decoration:none;justify-content:space-between;gap:8px;flex-wrap:wrap}
.rodape{margin-top:24px;font-size:14px;color:var(--suave);border-top:1px solid var(--linha);padding-top:12px}
.so-leitor{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
@keyframes entrar{from{opacity:0;transform:translateY(8px)}}
@keyframes surgir{from{opacity:0}}
@media (prefers-reduced-motion:reduce){*{animation-name:surgir!important;transition:none!important}button:active{transform:none}}
@media (forced-colors:active){.segmentos label:has(:checked){border:3px solid Highlight}.recibo,.faixa,.pergunta,.alerta,.falha,.cartao{border:1px solid CanvasText}}
`;
