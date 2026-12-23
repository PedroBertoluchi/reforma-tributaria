using System.Buffers;
using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization;

namespace Bertoluchi.ReformaTributaria;

internal static class NumeroCru
{
    private static string Texto(ref Utf8JsonReader leitor) => leitor.TokenType switch
    {
        JsonTokenType.String => leitor.GetString()!,
        JsonTokenType.Number => leitor.HasValueSequence
            ? Encoding.UTF8.GetString(leitor.ValueSequence)
            : Encoding.UTF8.GetString(leitor.ValueSpan),
        _ => throw new JsonException("Número ou texto esperado"),
    };

    public static DecimalExato Decimal(ref Utf8JsonReader leitor) =>
        DecimalExato.TentarLer(Texto(ref leitor), out var numero)
            ? numero
            : throw new JsonException("Número inválido");
}

/// <summary>Lê <see cref="DecimalExato"/> de número ou texto e o escreve como número JSON, com as casas.</summary>
public sealed class ConversorDeDecimal : JsonConverter<DecimalExato>
{
    /// <inheritdoc />
    public override DecimalExato Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options) =>
        NumeroCru.Decimal(ref reader);

    /// <inheritdoc />
    public override void Write(Utf8JsonWriter writer, DecimalExato value, JsonSerializerOptions options)
    {
        ArgumentNullException.ThrowIfNull(writer);
        writer.WriteRawValue(value.ToString());
    }
}

/// <summary>
/// Lê <see cref="DecimalExato"/> de número ou texto e o escreve como texto, sem notação científica.
/// </summary>
public sealed class DecimalEmTexto : JsonConverter<DecimalExato>
{
    /// <inheritdoc />
    public override DecimalExato Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options) =>
        NumeroCru.Decimal(ref reader);

    /// <inheritdoc />
    public override void Write(Utf8JsonWriter writer, DecimalExato value, JsonSerializerOptions options)
    {
        ArgumentNullException.ThrowIfNull(writer);
        writer.WriteStringValue(value.TextoSimples());
    }
}
