using System.Diagnostics.CodeAnalysis;
using System.Globalization;
using System.Text.Json;

namespace Bertoluchi.ReformaTributaria;

internal static class ConversaoDeValor
{
    public static ErroDeCalculo TipoErrado(string tipo, JsonElement valor) =>
        ErroDeCalculo.DeLeitura($"Cannot deserialize value of type `{tipo}` from {valor.ValueKind} value");

    public static bool SemValor(string texto) => Aparar(texto) is "" or "null";

    public static bool SemCodigo([NotNullWhen(false)] string? texto) => texto is null || Aparar(texto).Length == 0;

    public static bool SoEspacos([NotNullWhen(false)] string? texto) =>
        texto is null || texto.All(caractere => caractere is (>= '\t' and <= '\r') or (>= '\u001c' and <= ' ')
            or '\u1680' or (>= '\u2000' and <= '\u2006') or (>= '\u2008' and <= '\u200a') or '\u2028' or '\u2029'
            or '\u205f' or '\u3000');

    public static string Aparar(string texto)
    {
        var inicio = 0;
        var fim = texto.Length;
        while (inicio < fim && texto[inicio] <= ' ')
        {
            inicio++;
        }

        while (fim > inicio && texto[fim - 1] <= ' ')
        {
            fim--;
        }

        return texto[inicio..fim];
    }

    public static string ComoTexto(JsonElement valor) => valor.ValueKind switch
    {
        JsonValueKind.String => valor.GetString()!,
        JsonValueKind.Number or JsonValueKind.True or JsonValueKind.False => valor.GetRawText(),
        _ => throw TipoErrado("java.lang.String", valor),
    };

    public static DecimalExato? ParaDecimal(JsonElement valor)
    {
        var texto = valor.ValueKind switch
        {
            JsonValueKind.Number => valor.GetRawText(),
            JsonValueKind.String => Aparar(valor.GetString()!),
            _ => throw TipoErrado("java.math.BigDecimal", valor),
        };
        if (valor.ValueKind == JsonValueKind.String && SemValor(texto))
        {
            return null;
        }

        return DecimalExato.TentarLer(texto, out var numero) ? numero : throw NumeroInvalido(texto);
    }

    public static long ConverterInteiro(JsonElement valor, string tipo, bool longo)
    {
        ErroDeCalculo Invalido(string escrito) => ErroDeCalculo.DeLeitura(
            $"Cannot deserialize value of type `{tipo}` from String \"{escrito}\": not a valid `{tipo}` value");
        string escrito;
        if (valor.ValueKind == JsonValueKind.Number)
        {
            escrito = DecimalExato.TentarLer(valor.GetRawText(), out var numero)
                ? numero.Truncar(0).Valor.ToString(CultureInfo.InvariantCulture)
                : throw Invalido(valor.GetRawText());
        }
        else if (valor.ValueKind == JsonValueKind.String)
        {
            var texto = valor.GetString()!;
            escrito = Aparar(texto);
            var digitos = escrito.AsSpan(escrito.StartsWith('+') || escrito.StartsWith('-') ? 1 : 0);
            if (digitos.IsEmpty || digitos.IndexOfAnyExceptInRange('0', '9') >= 0)
            {
                throw Invalido(texto);
            }
        }
        else
        {
            throw TipoErrado(tipo, valor);
        }

        return long.TryParse(escrito, NumberStyles.AllowLeadingSign, CultureInfo.InvariantCulture, out var inteiro)
            && (longo || (inteiro >= int.MinValue && inteiro <= int.MaxValue))
            ? inteiro
            : throw ErroDeCalculo.DeLeitura($"Numeric value ({escrito}) out of range of `{tipo}`");
    }

    public static ErroDeCalculo NumeroInvalido(string texto) => ErroDeCalculo.DeLeitura(
        "Cannot deserialize value of type `java.math.BigDecimal` from String "
        + $"\"{(texto.Length > 80 ? texto[..80] : texto)}\": not a valid representation");
}
