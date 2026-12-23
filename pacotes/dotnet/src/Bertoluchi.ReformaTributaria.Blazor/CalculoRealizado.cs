using System.Text;
using System.Text.Json;

namespace Bertoluchi.ReformaTributaria.Blazor;

public sealed record ResumoDoCalculo(
    string Total,
    string Percentual,
    string Cbs,
    string IbsEstado,
    string IbsMunicipio,
    string Seletivo,
    bool Simulacao);

public sealed record CalculoRealizado(JsonElement Entrada, JsonElement Saida, ResumoDoCalculo Resumo)
{
    internal const int TamanhoMaximo = 30_000;

    private const int TextoMaximo = 64;

    public bool DetalheCortado { get; init; }

    internal static CalculoRealizado? Ler(string? detalhe)
    {
        if (string.IsNullOrEmpty(detalhe) || Encoding.UTF8.GetByteCount(detalhe) > TamanhoMaximo)
        {
            return null;
        }

        try
        {
            using var documento = JsonDocument.Parse(detalhe, new JsonDocumentOptions { MaxDepth = 32 });
            var raiz = documento.RootElement;
            if (raiz.ValueKind != JsonValueKind.Object
                || !raiz.TryGetProperty("resumo", out var resumo)
                || resumo.ValueKind != JsonValueKind.Object)
            {
                return null;
            }

            return new CalculoRealizado(
                Parte(raiz, "entrada"),
                Parte(raiz, "saida"),
                new ResumoDoCalculo(
                    Texto(resumo, "total"),
                    Texto(resumo, "percentual"),
                    Texto(resumo, "cbs"),
                    Texto(resumo, "ibsEstado"),
                    Texto(resumo, "ibsMunicipio"),
                    Texto(resumo, "seletivo"),
                    Marcado(resumo, "simulacao")))
            {
                DetalheCortado = Marcado(raiz, "detalheCortado"),
            };
        }
        catch (JsonException)
        {
            return null;
        }
    }

    private static JsonElement Parte(JsonElement raiz, string nome) =>
        raiz.TryGetProperty(nome, out var parte) ? parte.Clone() : default;

    private static bool Marcado(JsonElement objeto, string nome) =>
        objeto.TryGetProperty(nome, out var campo) && campo.ValueKind == JsonValueKind.True;

    private static string Texto(JsonElement resumo, string nome) =>
        resumo.TryGetProperty(nome, out var campo)
        && campo.ValueKind == JsonValueKind.String
        && campo.GetString() is { Length: <= TextoMaximo } texto
            ? texto
            : string.Empty;
}
