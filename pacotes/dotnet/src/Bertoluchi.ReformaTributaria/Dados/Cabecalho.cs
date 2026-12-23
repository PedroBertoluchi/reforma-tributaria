using System.Globalization;
using System.Text.Json;

namespace Bertoluchi.ReformaTributaria;

internal sealed class Cabecalho(string tabela, string[] colunas)
{
    private const string TipoErrado = "valor de tipo errado";
    private const string DataInvalida = "data inválida";

    private delegate bool Conversao<T>(JsonElement celula, out T valor);

    public Func<JsonElement[], string> Texto(string coluna) => Coluna<string>(coluna, TentarTexto);

    public Func<JsonElement[], string?> TextoOpcional(string coluna) => TextoOpcional(coluna, TentarTexto, TipoErrado);

    public Func<JsonElement[], bool> Logico(string coluna) => Coluna<bool>(coluna, TentarLogico);

    public Func<JsonElement[], bool?> LogicoOpcional(string coluna) => Opcional<bool>(coluna, TentarLogico);

    public Func<JsonElement[], int> Inteiro(string coluna) => Coluna<int>(coluna, TentarInteiro);

    public Func<JsonElement[], int?> InteiroOpcional(string coluna) => Opcional<int>(coluna, TentarInteiro);

    public Func<JsonElement[], DecimalExato> Numero(string coluna) => Coluna<DecimalExato>(coluna, TentarNumero);

    public Func<JsonElement[], DecimalExato?> NumeroOpcional(string coluna) =>
        Opcional<DecimalExato>(coluna, TentarNumero);

    public Func<JsonElement[], Periodo> Periodo()
    {
        var inicio = Coluna<string>("inicio", TentarData, DataInvalida);
        var fim = TextoOpcional("fim", TentarData, DataInvalida);
        return celulas => new Periodo(inicio(celulas), fim(celulas));
    }

    private Func<JsonElement[], T> Coluna<T>(string coluna, Conversao<T> converter, string defeito = TipoErrado)
    {
        var posicao = Array.IndexOf(colunas, coluna);
        if (posicao < 0)
        {
            throw BaseInvalida.NaTabela(tabela, $"não tem a coluna {coluna}");
        }

        return celulas => converter(celulas[posicao], out var valor)
            ? valor
            : throw BaseInvalida.NaTabela(tabela, $"tem {defeito} na coluna {coluna}");
    }

    private Func<JsonElement[], string?> TextoOpcional(string coluna, Conversao<string> converter, string defeito) =>
        Coluna(
            coluna,
            (JsonElement celula, out string? valor) =>
            {
                valor = null;
                if (Vazia(celula))
                {
                    return true;
                }

                var convertida = converter(celula, out var lido);
                valor = lido;
                return convertida;
            },
            defeito);

    private Func<JsonElement[], T?> Opcional<T>(string coluna, Conversao<T> converter)
        where T : struct =>
        Coluna(coluna, (JsonElement celula, out T? valor) =>
        {
            valor = null;
            if (Vazia(celula))
            {
                return true;
            }

            var convertida = converter(celula, out var lido);
            valor = lido;
            return convertida;
        });

    private static bool Vazia(JsonElement celula) =>
        celula.ValueKind == JsonValueKind.Null
        || (celula.ValueKind == JsonValueKind.String && celula.ValueEquals(""));

    private static bool TentarTexto(JsonElement celula, out string valor)
    {
        valor = celula.ValueKind switch
        {
            JsonValueKind.String => celula.GetString()!,
            JsonValueKind.Number => celula.GetRawText(),
            _ => "",
        };
        return celula.ValueKind is JsonValueKind.String or JsonValueKind.Number;
    }

    private static bool TentarData(JsonElement celula, out string valor) =>
        TentarTexto(celula, out valor) && DataIso.Valida(valor);

    private static bool TentarLogico(JsonElement celula, out bool valor)
    {
        valor = celula.ValueKind == JsonValueKind.True;
        return celula.ValueKind is JsonValueKind.True or JsonValueKind.False;
    }

    private static bool TentarInteiro(JsonElement celula, out int valor)
    {
        valor = 0;
        return TentarTexto(celula, out var texto)
            && int.TryParse(texto, NumberStyles.AllowLeadingSign, CultureInfo.InvariantCulture, out valor);
    }

    private static bool TentarNumero(JsonElement celula, out DecimalExato valor)
    {
        valor = default;
        return TentarTexto(celula, out var texto) && DecimalExato.TentarLer(texto, out valor);
    }
}
