using System.Globalization;
using System.Text.Json;

namespace Bertoluchi.ReformaTributaria;

internal readonly record struct ObjetoDeEntrada(JsonElement Elemento, string Prefixo, Validacao Validacao)
{
    public static T? Converter<T>(JsonElement origem, string nome, Func<JsonElement, T?> conversao)
    {
        T? ultimo = default;
        foreach (var propriedade in origem.EnumerateObject())
        {
            if (propriedade.NameEquals(nome))
            {
                var valor = propriedade.Value;
                ultimo = valor.ValueKind == JsonValueKind.Null ? default : conversao(valor);
            }
        }

        return ultimo;
    }

    public T? Converter<T>(string nome, Func<JsonElement, T?> conversao) => Converter(Elemento, nome, conversao);

    public static int Total(JsonElement origem, string nome)
    {
        var total = 0;
        foreach (var propriedade in origem.EnumerateObject())
        {
            if (propriedade.NameEquals(nome) && propriedade.Value.ValueKind == JsonValueKind.Array)
            {
                total += propriedade.Value.GetArrayLength();
            }
        }

        return total;
    }

    public int Total(string nome) => Total(Elemento, nome);

    public string? Texto(string nome) => Converter<string>(nome, ConversaoDeValor.ComoTexto);

    public DecimalExato? Numero(string nome) =>
        Converter<DecimalExato?>(nome, ConversaoDeValor.ParaDecimal);

    public long? Inteiro(string nome, bool longo = false) => Converter<long?>(nome, valor =>
        valor.ValueKind == JsonValueKind.String && ConversaoDeValor.SemValor(valor.GetString()!)
            ? null
            : ConversaoDeValor.ConverterInteiro(valor, longo ? "java.lang.Long" : "java.lang.Integer", longo));

    public DataHoraLida? DataHora(string nome) => Converter<DataHoraLida?>(nome, valor =>
    {
        var texto = ConversaoDeValor.ComoTexto(valor);
        return DataHoraLida.TentarLer(texto, out var dataHora)
            ? dataHora
            : throw ErroDeCalculo.DeLeitura(
                $"Campo '{nome}' [{texto}] inválido. Formato esperado: 'yyyy-MM-dd'T'HH:mm:ssXXX'. "
                + "Exemplo de valor: '2026-01-05T13:45:00-03:00 ou 2026-05-22T10:57:23Z'");
    });

    public ObjetoDeEntrada? Filho(string nome)
    {
        var (prefixo, validacao) = (Prefixo, Validacao);
        return Converter<ObjetoDeEntrada?>(nome, valor => valor.ValueKind == JsonValueKind.Object
            ? new ObjetoDeEntrada(valor, prefixo + nome + ".", validacao)
            : throw ConversaoDeValor.TipoErrado(nome, valor));
    }

    public IReadOnlyList<ObjetoDeEntrada>? Lista(string nome)
    {
        var informada = Converter<JsonElement?>(
            nome,
            static valor => valor.ValueKind == JsonValueKind.Array
                ? valor
                : throw ConversaoDeValor.TipoErrado("java.util.List", valor));
        if (informada is not { } valor)
        {
            return null;
        }

        var lista = new List<ObjetoDeEntrada>();
        foreach (var item in valor.EnumerateArray())
        {
            if (item.ValueKind is not (JsonValueKind.Object or JsonValueKind.Null))
            {
                throw ConversaoDeValor.TipoErrado(nome, item);
            }

            var posicao = lista.Count.ToString(CultureInfo.InvariantCulture);
            lista.Add(new ObjetoDeEntrada(item, $"{Prefixo}{nome}[{posicao}].", Validacao));
        }

        return lista;
    }

    public bool Nulo => Elemento.ValueKind == JsonValueKind.Null;
}
