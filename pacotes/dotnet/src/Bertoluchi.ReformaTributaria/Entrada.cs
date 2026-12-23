using System.Globalization;
using System.Text.Json;

namespace Bertoluchi.ReformaTributaria;

internal sealed class Validacao
{
    private const int LimiteDeViolacoes = 500;
    private readonly List<(string Campo, string Mensagem)> _violacoes = [];

    public IReadOnlyList<(string Campo, string Mensagem)> Violacoes => _violacoes;

    public void Adicionar(string campo, string mensagem)
    {
        if (_violacoes.Count < LimiteDeViolacoes)
        {
            _violacoes.Add((campo, mensagem));
        }
    }

    public void Concluir()
    {
        if (_violacoes.Count == 0)
        {
            return;
        }

        var partes = _violacoes
            .OrderBy(v => v.Campo, StringComparer.Ordinal)
            .ThenBy(v => v.Mensagem, StringComparer.Ordinal)
            .Select(v => $"[{v.Campo}: {v.Mensagem}] ");
        throw ErroDeCalculo.NaoPrevisto(
            "Um ou mais campos são inválidos - " + string.Concat(partes), 400, "Campos inválidos.");
    }
}

internal readonly record struct Objeto(JsonElement Elemento, string Prefixo, Validacao Validacao)
{
    private static ErroDeCalculo Leitura(string mensagem) => ErroDeCalculo.NaoPrevisto("JSON parse error: " + mensagem);

    private static ErroDeCalculo TipoErrado(string tipo, JsonElement v) =>
        Leitura($"Cannot deserialize value of type `{tipo}` from {v.ValueKind} value");

    public static T? Convertido<T>(JsonElement origem, string nome, Func<JsonElement, T?> converter)
    {
        T? ultimo = default;
        foreach (var p in origem.EnumerateObject())
        {
            if (p.NameEquals(nome))
            {
                ultimo = p.Value.ValueKind == JsonValueKind.Null ? default : converter(p.Value);
            }
        }

        return ultimo;
    }

    public T? Convertido<T>(string nome, Func<JsonElement, T?> converter) => Convertido(Elemento, nome, converter);

    public static int Total(JsonElement origem, string nome)
    {
        var total = 0;
        foreach (var p in origem.EnumerateObject())
        {
            if (p.NameEquals(nome) && p.Value.ValueKind == JsonValueKind.Array)
            {
                total += p.Value.GetArrayLength();
            }
        }

        return total;
    }

    public int Total(string nome) => Total(Elemento, nome);

    public static bool SemValor(string texto) => texto.Trim() is "" or "null";

    private static string ComoTexto(JsonElement v) => v.ValueKind switch
    {
        JsonValueKind.String => v.GetString()!,
        JsonValueKind.Number or JsonValueKind.True or JsonValueKind.False => v.GetRawText(),
        _ => throw TipoErrado("java.lang.String", v),
    };

    public static long ConverterInteiro(JsonElement v, string tipo, bool longo)
    {
        ErroDeCalculo Invalido(string t) => Leitura($"Cannot deserialize value of type `{tipo}` from String \"{t}\": not a valid `{tipo}` value");
        string escrito;
        if (v.ValueKind == JsonValueKind.Number)
        {
            escrito = DecimalExato.TentarLer(v.GetRawText(), out var n)
                ? n.Truncar(0).Valor.ToString(CultureInfo.InvariantCulture)
                : throw Invalido(v.GetRawText());
        }
        else if (v.ValueKind == JsonValueKind.String)
        {
            var texto = v.GetString()!;
            escrito = texto.Trim();
            var digitos = escrito.AsSpan(escrito.StartsWith('+') || escrito.StartsWith('-') ? 1 : 0);
            if (digitos.IsEmpty || digitos.IndexOfAnyExceptInRange('0', '9') >= 0)
            {
                throw Invalido(texto);
            }
        }
        else
        {
            throw TipoErrado(tipo, v);
        }

        return long.TryParse(escrito, NumberStyles.AllowLeadingSign, CultureInfo.InvariantCulture, out var inteiro)
            && (longo || (inteiro >= int.MinValue && inteiro <= int.MaxValue))
            ? inteiro
            : throw Leitura($"Numeric value ({escrito}) out of range of `{tipo}`");
    }

    public string? Texto(string nome) => Convertido<string>(nome, ComoTexto);

    public DecimalExato? Numero(string nome) => Convertido<DecimalExato?>(nome, static v =>
    {
        var texto = v.ValueKind switch
        {
            JsonValueKind.Number => v.GetRawText(),
            JsonValueKind.String => v.GetString()!.Trim(),
            _ => throw TipoErrado("java.math.BigDecimal", v),
        };
        if (v.ValueKind == JsonValueKind.String && SemValor(texto))
        {
            return null;
        }

        return DecimalExato.TentarLer(texto, out var n)
            ? n
            : throw Leitura(
                $"Cannot deserialize value of type `java.math.BigDecimal` from String \"{(texto.Length > 80 ? texto[..80] : texto)}\": not a valid representation");
    });

    public long? Inteiro(string nome, bool longo = false) => Convertido<long?>(nome, v =>
        v.ValueKind == JsonValueKind.String && SemValor(v.GetString()!)
            ? null
            : ConverterInteiro(v, longo ? "java.lang.Long" : "java.lang.Integer", longo));

    public DataHoraLida? DataHora(string nome) => Convertido<DataHoraLida?>(nome, v =>
    {
        var texto = ComoTexto(v);
        return DataHoraLida.TentarLer(texto, out var d)
            ? d
            : throw Leitura(
                $"Campo '{nome}' [{texto}] inválido. Formato esperado: 'yyyy-MM-dd'T'HH:mm:ssXXX'. Exemplo de valor: '2026-01-05T13:45:00-03:00 ou 2026-05-22T10:57:23Z'");
    });

    public Objeto? Filho(string nome)
    {
        var (prefixo, validacao) = (Prefixo, Validacao);
        return Convertido<Objeto?>(nome, v => v.ValueKind == JsonValueKind.Object
            ? new Objeto(v, prefixo + nome + ".", validacao)
            : throw TipoErrado(nome, v));
    }

    public IReadOnlyList<Objeto>? Lista(string nome)
    {
        if (Convertido<JsonElement?>(nome, static v =>
            v.ValueKind == JsonValueKind.Array ? v : throw TipoErrado("java.util.List", v)) is not { } v)
        {
            return null;
        }

        var lista = new List<Objeto>();
        foreach (var item in v.EnumerateArray())
        {
            if (item.ValueKind is not (JsonValueKind.Object or JsonValueKind.Null))
            {
                throw TipoErrado(nome, item);
            }

            lista.Add(new Objeto(item, $"{Prefixo}{nome}[{lista.Count.ToString(CultureInfo.InvariantCulture)}].", Validacao));
        }

        return lista;
    }

    public bool Nulo => Elemento.ValueKind == JsonValueKind.Null;

    public void Violar(string campo, string mensagem) => Validacao.Adicionar(Prefixo + campo, mensagem);

    public void Obrigatorio(string campo, object? valor)
    {
        if (valor is null)
        {
            Violar(campo, "não deve ser nulo");
        }
    }

    public DecimalExato? NaoNegativo(string campo)
    {
        var v = Numero(campo);
        if (v is { Sinal: < 0 })
        {
            Violar(campo, "deve ser maior ou igual a 0");
        }

        return v;
    }

    public void Faixa(string campo, long? valor, long minimo, long maximo)
    {
        if (valor < minimo)
        {
            Violar(campo, "deve ser maior que ou igual à " + minimo.ToString(CultureInfo.InvariantCulture));
        }

        if (valor > maximo)
        {
            Violar(campo, "deve ser menor que ou igual à " + maximo.ToString(CultureInfo.InvariantCulture));
        }
    }

    public void Tamanho(string campo, string? valor, int tamanho)
    {
        if (valor is not null && valor.Length != tamanho)
        {
            var t = tamanho.ToString(CultureInfo.InvariantCulture);
            Violar(campo, $"tamanho deve ser entre {t} e {t}");
        }
    }

    public void Digitos(string campo, DecimalExato? valor, int inteiros, int casas)
    {
        if (valor is { } v && (v.DigitosInteiros > inteiros || v.Escala > casas))
        {
            Violar(campo, string.Create(
                CultureInfo.InvariantCulture,
                $"valor númerico fora do limite (<{inteiros} dígito>.<{casas} dígitos> esperar)"));
        }
    }
}

internal readonly record struct DataHoraLida(DateOnly Data, string Texto)
{
    private const string Molde = "0000-00-00T00:00:00";

    public static bool TentarLer(string texto, out DataHoraLida lida)
    {
        lida = default;
        if (texto.Length != 20 && texto.Length != 25)
        {
            return false;
        }

        for (var i = 0; i < Molde.Length; i++)
        {
            if (Molde[i] == '0' ? !char.IsAsciiDigit(texto[i]) : texto[i] != Molde[i])
            {
                return false;
            }
        }

        if (!DateTime.TryParseExact(
                texto.AsSpan(0, 19), "yyyy-MM-dd'T'HH:mm:ss", CultureInfo.InvariantCulture, DateTimeStyles.None, out var local))
        {
            return false;
        }

        var fuso = texto[19..];
        if (fuso != "Z")
        {
            if (fuso.Length != 6 || fuso[0] is not ('+' or '-') || fuso[3] != ':'
                || !int.TryParse(fuso.AsSpan(1, 2), NumberStyles.None, CultureInfo.InvariantCulture, out var horas)
                || !int.TryParse(fuso.AsSpan(4, 2), NumberStyles.None, CultureInfo.InvariantCulture, out var minutos)
                || minutos > 59 || horas * 60 + minutos > 18 * 60)
            {
                return false;
            }

            if (horas == 0 && minutos == 0)
            {
                fuso = "Z";
            }
        }

        lida = new DataHoraLida(DateOnly.FromDateTime(local), texto[..19] + fuso);
        return true;
    }
}
