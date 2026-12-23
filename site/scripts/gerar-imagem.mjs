import { chromium } from "@playwright/test";
import { fileURLToPath } from "node:url";
import { servir } from "../../ferramentas/servir.mjs";

const site = fileURLToPath(new URL("..", import.meta.url));
const VENDA = "#codigo=122011200&valor=1200.00&data=2027-03-01";
const TAMANHO = { viewport: { width: 800, height: 420 }, deviceScaleFactor: 1.5 };

const COMPOSICAO = `
  body { overflow: hidden; }
  .topo, main { padding-inline: 32px; }
  .topo { height: 48px; }
  .topo nav, .dados, main > :not(.documento), body > :not(.topo, main) { display: none; }
  .documento { display: grid; grid-template-columns: 1fr 360px; align-items: start; }
  .cabecalho { display: block; border: 0; }
  .titulo { padding: 20px 32px 0 0; }
  h1 { font-size: 46px; }
  .titulo p { margin-top: 20px; font-size: 18px; text-wrap: balance; }
`;
const SO_O_CUPOM = `
  .venda, .complementares, .acoes, .barra { display: none; }
  .documento { border: 0; }
  .conta { display: block; }
`;

const servidor = await servir(site + "dist", 0);
const navegador = await chromium.launch({
  ...(process.platform === "win32" ? { channel: "msedge" } : {}),
  args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"],
});
try {
  const pagina = await navegador.newPage({ ...TAMANHO, colorScheme: "light", bypassCSP: true });
  await pagina.goto(`http://127.0.0.1:${servidor.address().port}/${VENDA}`, { waitUntil: "networkidle" });
  const calculadora = pagina.locator("#calculadora");
  await calculadora.locator(".total").waitFor();
  await pagina.addStyleTag({ content: COMPOSICAO });
  await calculadora.evaluate(({ shadowRoot }, css) => {
    const folha = new CSSStyleSheet();
    folha.replaceSync(css);
    shadowRoot.adoptedStyleSheets = [...shadowRoot.adoptedStyleSheets, folha];
  }, SO_O_CUPOM);
  await pagina.evaluate(() => scrollTo(0, 0));
  await pagina.screenshot({ path: site + "publico/og.png" });
} finally {
  await navegador.close();
  servidor.close();
}
