using System.Text;
using System.Text.Json;

namespace Bertoluchi.ReformaTributaria.Blazor;

/// <summary>Valores principais de um cálculo, em texto com ponto decimal.</summary>
/// <param name="Total">Soma dos tributos, em reais.</param>
/// <param name="Percentual">Total sobre a base de cálculo, em porcentagem.</param>
/// <param name="Cbs">CBS, em reais.</param>
/// <param name="IbsEstado">IBS estadual, em reais.</param>
/// <param name="IbsMunicipio">IBS municipal, em reais.</param>
/// <param name="Seletivo">Imposto Seletivo, em reais.</param>
/// <param name="Simulacao">Se o cálculo usa alíquota informada por quem usa.</param>
public sealed record ResumoDoCalculo(
    string Total,
    string Percentual,
    string Cbs,
    string IbsEstado,
    string IbsMunicipio,
    string Seletivo,
    bool Simulacao);

/// <summary>Cálculo feito no navegador.</summary>
/// <param name="Entrada">Pedido enviado ao motor; indefinido quando o detalhe foi cortado.</param>
/// <param name="Saida">Resposta do motor; indefinida quando o detalhe foi cortado.</param>
/// <param name="Resumo">Valores principais.</param>
public sealed record CalculoRealizado(JsonElement Entrada, JsonElement Saida, ResumoDoCalculo Resumo)
{
    internal const int TamanhoMaximo = 30_000;

    private const int TextoMaximo = 64;

    /// <summary>O detalhe passou de 30 mil bytes em UTF-8 e só o Resumo chegou.</summary>
    public bool DetalheCortado { get; init; }

    internal static CalculoRealizado? Ler(string? detalhe)
    {
        if (string.IsNullOrEmpty(detalhe) || Encoding.UTF8.GetByteCount(detalhe) > TamanhoMaximo)
        {
            return null;
        }

        try
        {
            var opcoes = new JsonDocumentOptions { MaxDepth = 32 };
            using var documento = JsonDocument.Parse(Encoding.UTF8.GetBytes(detalhe), opcoes);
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
        catch (Exception falha) when (falha is JsonException or InvalidOperationException)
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
