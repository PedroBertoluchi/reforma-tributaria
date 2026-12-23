using System.Buffers;
using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization;

namespace Bertoluchi.ReformaTributaria;

internal static class NumeroCru
{
    public static string Texto(ref Utf8JsonReader leitor) => leitor.TokenType switch
    {
        JsonTokenType.String => leitor.GetString()!,
        JsonTokenType.Number => Encoding.UTF8.GetString(
            leitor.HasValueSequence ? leitor.ValueSequence.ToArray() : leitor.ValueSpan.ToArray()),
        _ => throw new JsonException("Número ou texto esperado"),
    };
}

internal sealed class ConversorDeDecimal : JsonConverter<DecimalExato>
{
    public override DecimalExato Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options) =>
        DecimalExato.TentarLer(NumeroCru.Texto(ref reader), out var v) ? v : throw new JsonException("Número inválido");

    public override void Write(Utf8JsonWriter writer, DecimalExato value, JsonSerializerOptions options) =>
        writer.WriteRawValue(value.ToString());
}

internal sealed class TextoOuNumero : JsonConverter<string>
{
    public override string Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options) =>
        NumeroCru.Texto(ref reader);

    public override void Write(Utf8JsonWriter writer, string value, JsonSerializerOptions options) =>
        writer.WriteStringValue(value);
}
