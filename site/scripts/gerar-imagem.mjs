import { chromium } from "@playwright/test";
import { fileURLToPath } from "node:url";
import { servir } from "../../ferramentas/servir.mjs";

const site = fileURLToPath(new URL("..", import.meta.url));
const servidor = await servir(site + "dist", 0);
const navegador = await chromium.launch({
  ...(process.platform === "win32" ? { channel: "msedge" } : {}),
  args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"],
});
try {
  const pagina = await navegador.newPage({ viewport: { width: 1200, height: 630 }, colorScheme: "light", reducedMotion: "reduce" });
  await pagina.goto(`http://127.0.0.1:${servidor.address().port}/#codigo=122011200&valor=1200.00&data=2027-03-01`, { waitUntil: "networkidle" });
  await pagina.locator("#calculadora .total").first().waitFor();
  const recibo = await pagina.locator("#calculadora").evaluate((e) => {
    const texto = (no) => no.textContent.trim();
    return {
      total: texto(e.shadowRoot.querySelector(".total")),
      linhas: [...e.shadowRoot.querySelectorAll(".recibo tr")].map((linha) => {
        const celulas = [...linha.children].map(texto);
        return [celulas[0], celulas.at(-1)];
      }).filter(([nome, valor]) => nome && valor.startsWith("R$")),
    };
  });
  const marca = await pagina.locator(".marca img").evaluate((img) => img.src);
  const dentes = ["0 0", "100% 0"];
  for (let i = 24; i > 0; i--) dentes.push(`${((i - 0.5) / 24) * 100}% 100%`, `${((i - 1) / 24) * 100}% 0`);
  const imagem = await navegador.newPage({ viewport: { width: 1200, height: 630 } });
  const icone = await (await fetch(marca)).text();
  await imagem.setContent(`<style>
    body{margin:0;width:1200px;height:630px;box-sizing:border-box;padding:72px;display:grid;grid-template-columns:1fr 440px;gap:64px;align-items:center;background:#f6f5f1;color:#17211f;font:28px/1.4 system-ui,"Segoe UI",sans-serif}
    .marca{display:flex;align-items:center;gap:16px;font-weight:700}.marca svg{width:48px;height:48px}
    h1{margin:40px 0 24px;font-size:68px;line-height:1.08;letter-spacing:-.02em;text-wrap:balance}p{margin:0;color:#4c5956}
    .recibo{background:#fff;border:1px solid #dde1dd;border-bottom:0;border-radius:16px 16px 0 0;padding:36px;position:relative;font-variant-numeric:tabular-nums}
    .recibo::after{content:"";position:absolute;left:0;right:0;top:100%;height:14px;background:#fff;clip-path:polygon(${dentes.join(",")})}
    .rotulo{font-size:22px;font-weight:600;color:#17211f}.total{font-size:80px;font-weight:700;line-height:1.2;margin-bottom:16px}
    dl{margin:0;font-size:22px}dl div{display:flex;justify-content:space-between;gap:16px;border-top:1px solid #dde1dd;padding:14px 0}dt,dd{margin:0;white-space:nowrap}
  </style>
  <div><div class="marca">${icone}Reforma Tributária</div><h1>Quanto de imposto cai nesta venda?</h1><p>CBS, IBS e Imposto Seletivo.<br>Grátis e no seu navegador.</p></div>
  <div class="recibo"><p class="rotulo">Pré-escola, venda de R$ 1.200,00</p><div class="total">${recibo.total}</div><dl>${recibo.linhas.map(([nome, valor]) => `<div><dt>${nome}</dt><dd>${valor}</dd></div>`).join("")}</dl></div>`);
  await imagem.screenshot({ path: site + "publico/og.png" });
} finally {
  await navegador.close();
  servidor.close();
}
