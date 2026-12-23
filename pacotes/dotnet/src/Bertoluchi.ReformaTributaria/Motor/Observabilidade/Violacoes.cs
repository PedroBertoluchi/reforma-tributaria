using System.Globalization;
using System.Text.Json;
using System.Text.Json.Nodes;

namespace Bertoluchi.ReformaTributaria.Motor;

internal sealed record Detalhe(string Tipo, string Titulo, string Codigo, string Ponteiro, string Mensagem)
{
    public JsonObject Json() => Saida.Objeto(
        ("type", Saida.Texto(Tipo)),
        ("title", Saida.Texto(Titulo)),
        ("code", Saida.Texto(Codigo)),
        ("pointer", Saida.Texto(Ponteiro)),
        ("detail", Saida.Texto(Mensagem)));
}

internal static class Violacoes
{
    private static readonly (string Prefixo, string Codigo, string Titulo)[] Codigos =
    [
        ("não deve ser nulo", "VAL-001", "Campo obrigatório não informado"),
        ("não deve estar em branco", "VAL-002", "Campo obrigatório em branco"),
        ("não deve estar vazio", "VAL-003", "Lista ou campo não pode estar vazio"),
        ("tamanho deve ser", "VAL-004", "Tamanho fora do intervalo permitido"),
        ("deve ser maior que ou igual à ", "VAL-005", "Valor abaixo do mínimo permitido"),
        ("deve ser menor que ou igual à ", "VAL-006", "Valor acima do máximo permitido"),
        ("deve ser menor que ou igual a ", "VAL-008", "Valor decimal acima do máximo permitido"),
        ("Informar somente", "VAL-009", "Formato inválido"),
        ("valor númerico fora", "VAL-010", "Quantidade de dígitos inválida"),
        ("deve ser maior ou igual a 0", "VAL-013", "Valor deve ser positivo ou zero"),
    ];

    private static readonly HashSet<string> Textuais = new(StringComparer.Ordinal)
    {
        "id", "versao", "uf", "cst", "cClassTrib", "ncm", "nbs", "unidade",
    };

    private static readonly HashSet<string> Inteiros = new(StringComparer.Ordinal) { "numero", "municipio", "tpDoc" };

    public static string? Recebido(JsonElement origem, string caminho)
    {
        var valor = origem;
        var nomes = caminho.Split('.');
        foreach (var nome in nomes)
        {
            if (valor.ValueKind != JsonValueKind.Object || !valor.TryGetProperty(nome, out valor))
            {
                return null;
            }
        }

        if (valor.ValueKind == JsonValueKind.Array)
        {
            return valor.GetArrayLength() == 0 ? "[]" : null;
        }

        var texto = valor.ValueKind switch
        {
            JsonValueKind.String => valor.GetString(),
            JsonValueKind.Number => valor.GetRawText(),
            JsonValueKind.True or JsonValueKind.False when Textuais.Contains(nomes[^1]) => valor.GetRawText(),
            _ => null,
        };
        if (texto is null || Textuais.Contains(nomes[^1]))
        {
            return texto;
        }

        if (valor.ValueKind == JsonValueKind.String && Objeto.SemValor(texto))
        {
            return null;
        }

        if (Inteiros.Contains(nomes[^1]))
        {
            return Objeto.ConverterInteiro(valor, "java.lang.Long", true).ToString(CultureInfo.InvariantCulture);
        }

        return DecimalExato.TentarLer(texto.Trim(), out var numero) ? numero.ToString() : null;
    }

    public static IReadOnlyList<JsonObject> Montar(
        IReadOnlyList<(string Campo, string Mensagem)> violacoes,
        JsonElement origem,
        string endereco,
        Func<string, string> ponteiro) =>
        violacoes
            .Select(v =>
            {
                var achado = Codigos.FirstOrDefault(c => v.Mensagem.StartsWith(c.Prefixo, StringComparison.Ordinal));
                var (codigo, titulo) = achado.Codigo is null
                    ? ("VAL-000", "Erro de validação não categorizado")
                    : (achado.Codigo, achado.Titulo);
                var recebido = Recebido(origem, v.Campo) is { } r ? $", recebido: '{r}'" : "";
                return new Detalhe(
                    $"{endereco}?codigo={codigo}", titulo, codigo, ponteiro(v.Campo), $"Campo '{v.Campo}' {v.Mensagem}{recebido}");
            })
            .OrderBy(d => $"{d.Ponteiro}|{d.Codigo}|{d.Mensagem}", StringComparer.Ordinal)
            .Select(d => d.Json())
            .ToList();
}
