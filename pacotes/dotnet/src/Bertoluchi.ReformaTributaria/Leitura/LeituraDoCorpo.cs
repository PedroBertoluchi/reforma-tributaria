using System.Text;
using System.Text.Json;

namespace Bertoluchi.ReformaTributaria;

internal static class LeituraDoCorpo
{
    public const int LimiteDeCorpo = 4 * 1024 * 1024;
    public const int LimiteDeProfundidade = 32;

    public static bool AcimaDoLimite(string corpo) =>
        corpo.Length > LimiteDeCorpo || Encoding.UTF8.GetByteCount(corpo) > LimiteDeCorpo;

    public static string SemSurrogateSolto(string corpo) =>
        corpo.AsSpan().IndexOfAnyInRange('\uD800', '\uDFFF') < 0 || AcimaDoLimite(corpo)
            ? corpo
            : Encoding.UTF8.GetString(Encoding.UTF8.GetBytes(corpo));

    public static ErroDeCalculo CorpoAusente(string assinatura) =>
        ErroDeCalculo.NaoPrevisto("Required request body is missing: public " + assinatura);

    public static ErroDeCalculo RaizInvalida(JsonElement raiz, string tipo) =>
        ErroDeCalculo.DeLeitura(raiz.ValueKind switch
        {
            JsonValueKind.Array =>
                $"Cannot deserialize value of type `{tipo}` from Array value (token `JsonToken.START_ARRAY`)",
            JsonValueKind.String => $"Cannot construct instance of `{tipo}` (although at least one Creator exists): "
                + "no String-argument constructor/factory method to deserialize from String value "
                + $"('{raiz.GetString()}')",
            _ => $"Cannot deserialize value of type `{tipo}`",
        });
}
