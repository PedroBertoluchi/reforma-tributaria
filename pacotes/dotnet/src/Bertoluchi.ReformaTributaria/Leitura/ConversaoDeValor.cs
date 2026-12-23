using System.Globalization;
using System.Text.Json;

namespace Bertoluchi.ReformaTributaria;

internal static class ConversaoDeValor
{
    public static ErroDeCalculo TipoErrado(string tipo, JsonElement valor) =>
        ErroDeCalculo.DeLeitura($"Cannot deserialize value of type `{tipo}` from {valor.ValueKind} value");

    public static bool SemValor(string texto) => texto.Trim() is "" or "null";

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
            JsonValueKind.String => valor.GetString()!.Trim(),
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
            escrito = texto.Trim();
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
