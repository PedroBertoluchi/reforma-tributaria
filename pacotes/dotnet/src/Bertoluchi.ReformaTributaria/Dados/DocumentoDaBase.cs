using System.Text.Json;

namespace Bertoluchi.ReformaTributaria;

internal static class DocumentoDaBase
{
    public static JsonDocument Abrir(string json)
    {
        try
        {
            return JsonDocument.Parse(json);
        }
        catch (JsonException erro)
        {
            throw BaseInvalida.SemEstrutura(erro);
        }
    }

    public static JsonElement Membro(JsonElement objeto, string nome, JsonValueKind tipo) =>
        objeto.ValueKind == JsonValueKind.Object
        && objeto.TryGetProperty(nome, out var membro)
        && membro.ValueKind == tipo
            ? membro
            : throw BaseInvalida.SemEstrutura();
}
