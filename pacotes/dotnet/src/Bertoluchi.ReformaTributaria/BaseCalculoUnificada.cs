using System.Globalization;
using System.Text.Json;

namespace Bertoluchi.ReformaTributaria;

internal static class BaseCalculoUnificada
{
    private sealed record Elemento(
        string Campo, int Sinal, bool Rg, bool Is, bool Sn, int Inicio = 2026, int Fim = 2033, bool So55 = false,
        string? Natureza = null);

    private static readonly Elemento[] Elementos =
    [
        new("vProd", 1, true, true, true),
        new("vFrete", 1, true, true, true),
        new("vSeg", 1, true, true, true),
        new("vOutro", 1, true, true, true),
        new("vII", 1, true, true, false, So55: true, Natureza: "BEM"),
        new("vIS", 1, true, false, true, Inicio: 2027),
        new("vDesc", -1, true, true, true),
        new("vPIS", -1, true, true, false, Fim: 2026),
        new("vCOFINS", -1, true, true, false, Fim: 2026),
        new("vICMS", -1, true, true, false, Fim: 2032, Natureza: "BEM"),
        new("vICMSUFDest", -1, true, true, false, Fim: 2032, So55: true, Natureza: "BEM"),
        new("vFCP", -1, true, true, false, Fim: 2032, Natureza: "BEM"),
        new("vFCPUFDest", -1, true, true, false, Fim: 2032, So55: true, Natureza: "BEM"),
        new("vICMSMono", -1, true, true, false, Fim: 2032, Natureza: "BEM"),
        new("vISSQN", -1, true, true, false, Fim: 2032, Natureza: "SERVICO"),
    ];

    private static string? LerNatureza(string? texto) => texto?.ToUpperInvariant() switch
    {
        "BEM" => "BEM",
        "SERVICO" or "SERVIÇO" => "SERVICO",
        _ => null,
    };

    public static void Calcular(Nucleo nucleo, Objeto e, Utf8JsonWriter s)
    {
        var ano = e.Inteiro("anoFatoGerador");
        var natureza = LerNatureza(e.Texto("natureza"));
        var documento = e.Inteiro("tipoDocumento");
        e.Obrigatorio("anoFatoGerador", ano);
        e.Obrigatorio("natureza", natureza);
        e.Obrigatorio("tipoDocumento", documento);
        var componentes = e with { Prefixo = "componentes." };
        var valores = Elementos.Select(x => componentes.NaoNegativo(x.Campo)).ToArray();
        e.Validacao.Concluir();
        if (documento is not (55 or 65))
        {
            throw nucleo.CampoInvalido("Tipo de documento deve ser 55 (NF-e) ou 65 (NFC-e)");
        }

        DecimalExato rg = default, seletivo = default, sn = default;
        var avisos = new List<string>();
        for (var i = 0; i < Elementos.Length; i++)
        {
            var x = Elementos[i];
            if (valores[i] is not { Sinal: not 0 } valor)
            {
                continue;
            }

            if (ano < x.Inicio || ano > x.Fim)
            {
                avisos.Add(string.Create(CultureInfo.InvariantCulture,
                    $"Campo {x.Campo} não compõe as bases para o ano {ano} (vigência {x.Inicio}–{x.Fim}) e foi ignorado no cálculo"));
            }
            else if (x.Natureza is not null && x.Natureza != natureza)
            {
                avisos.Add($"Campo {x.Campo} não compõe as bases para a natureza {natureza} (aplicável apenas a {x.Natureza}) e foi ignorado no cálculo");
            }
            else if (x.So55 && documento != 55)
            {
                avisos.Add(string.Create(CultureInfo.InvariantCulture,
                    $"Campo {x.Campo} não compõe as bases para o documento modelo {documento} e foi ignorado no cálculo"));
            }
            else
            {
                var parcela = x.Sinal > 0 ? valor : DecimalExato.Zero - valor;
                rg += x.Rg ? parcela : default;
                seletivo += x.Is ? parcela : default;
                sn += x.Sn ? parcela : default;
            }
        }

        avisos.Sort(StringComparer.Ordinal);
        s.WriteStartObject();
        s.WriteStartArray("avisos");
        avisos.ForEach(s.WriteStringValue);
        s.WriteEndArray();
        s.Numero("baseIS", seletivo.ComEscala(2));
        s.Numero("baseRG", rg.ComEscala(2));
        s.Numero("baseSN", sn.ComEscala(2));
        s.WriteEndObject();
    }
}
