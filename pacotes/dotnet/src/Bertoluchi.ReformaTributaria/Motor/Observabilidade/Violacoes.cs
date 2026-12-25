using System.Collections.Frozen;
using System.Globalization;
using System.Text.Json;

namespace Bertoluchi.ReformaTributaria.Motor.Observabilidade;

internal sealed record RegraDeViolacao(string Prefixo, string Codigo, string Titulo);

internal static class Violacoes
{
    private static readonly RegraDeViolacao NaoCategorizada =
        new("", "VAL-000", "Erro de validação não categorizado");

    private static readonly RegraDeViolacao[] Regras =
    [
        new("não deve ser nulo", "VAL-001", "Campo obrigatório não informado"),
        new("não deve estar em branco", "VAL-002", "Campo obrigatório em branco"),
        new("não deve estar vazio", "VAL-003", "Lista ou campo não pode estar vazio"),
        new("tamanho deve ser", "VAL-004", "Tamanho fora do intervalo permitido"),
        new("deve ser maior que ou igual à ", "VAL-005", "Valor abaixo do mínimo permitido"),
        new("deve ser menor que ou igual à ", "VAL-006", "Valor acima do máximo permitido"),
        new("deve ser maior que ou igual a ", "VAL-007", "Valor decimal abaixo do mínimo permitido"),
        new("deve ser menor que ou igual a ", "VAL-008", "Valor decimal acima do máximo permitido"),
        new("Informar somente", "VAL-009", "Formato inválido"),
        new("valor númerico fora", "VAL-010", "Quantidade de dígitos inválida"),
        new("deve ser maior ou igual a 0", "VAL-013", "Valor deve ser positivo ou zero"),
    ];

    private static readonly FrozenSet<string> Textuais = FrozenSet.ToFrozenSet(
        [
            CamposDaEntrada.Id, CamposDaEntrada.Versao, CamposDaEntrada.Uf, CamposDaEntrada.Cst,
            CamposDaEntrada.Classificacao, CamposDaEntrada.Ncm, CamposDaEntrada.Nbs, CamposDaEntrada.Unidade,
        ],
        StringComparer.Ordinal);

    private static readonly FrozenSet<string> Inteiros = FrozenSet.ToFrozenSet(
        [CamposDaEntrada.Numero, CamposDaEntrada.Municipio, CamposDaEntrada.TipoDeDocumento], StringComparer.Ordinal);

    public static IReadOnlyList<Violacao> Montar(
        IReadOnlyList<ViolacaoDeCampo> violacoes,
        JsonElement origem,
        string endereco,
        Func<string, string> ponteiro) =>
        violacoes
            .Select(violacao => Descrever(violacao, origem, endereco, ponteiro))
            .OrderBy(erro => $"{erro.Pointer}|{erro.Code}|{erro.Detail}", StringComparer.Ordinal)
            .ToList();

    private static Violacao Descrever(
        ViolacaoDeCampo violacao, JsonElement origem, string endereco, Func<string, string> ponteiro)
    {
        var (campo, mensagem) = violacao;
        var regra = Array.Find(Regras, candidata => mensagem.StartsWith(candidata.Prefixo, StringComparison.Ordinal))
            ?? NaoCategorizada;
        var recebido = Recebido(origem, campo) is { } valor ? $", recebido: '{valor}'" : "";
        return new Violacao
        {
            Type = $"{endereco}?codigo={regra.Codigo}",
            Title = regra.Titulo,
            Code = regra.Codigo,
            Pointer = ponteiro(campo),
            Detail = $"Campo '{campo}' {mensagem}{recebido}",
        };
    }

    private static string? Recebido(JsonElement origem, string caminho)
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

        var textual = Textuais.Contains(nomes[^1]);
        var texto = valor.ValueKind switch
        {
            JsonValueKind.String => valor.GetString(),
            JsonValueKind.Number => valor.GetRawText(),
            JsonValueKind.True or JsonValueKind.False when textual => valor.GetRawText(),
            _ => null,
        };
        if (texto is null || textual)
        {
            return texto;
        }

        if (valor.ValueKind == JsonValueKind.String && ConversaoDeValor.SemValor(texto))
        {
            return null;
        }

        if (Inteiros.Contains(nomes[^1]))
        {
            return ConversaoDeValor.ConverterInteiro(valor, "java.lang.Long", true)
                .ToString(CultureInfo.InvariantCulture);
        }

        return DecimalExato.TentarLer(ConversaoDeValor.Aparar(texto), out var numero) ? numero.ToString() : null;
    }
}
