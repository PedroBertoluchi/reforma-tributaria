using System.Text;
using System.Text.Json;

namespace Bertoluchi.ReformaTributaria;

internal sealed record Problema(string Codigo, string Titulo, string Caminho, string? Campo, EstadoDoItem? Estado);

internal sealed partial class BaseDeDados
{
    private sealed record Excecao(int Status, Dictionary<string, string> Mensagens);

    private sealed record ProblemaDaExcecao(string Excecao, Problema Problema);

    private sealed record Erros(
        Dictionary<string, Excecao> Excecoes,
        Dictionary<string, Problema> PorExcecao,
        Dictionary<string, Problema> PorCodigo);

    public Problema? Problema(string codigo) =>
        codigo.Length > 0 ? _erros.PorCodigo.GetValueOrDefault(codigo) : null;

    public ErroDeCalculo CampoInvalido(string mensagem)
    {
        var problema = _erros.PorExcecao["CampoInvalidoException"];
        return new ErroDeCalculo(problema.Codigo, mensagem, 400, problema.Titulo, problema.Caminho);
    }

    public ErroDeCalculo Erro(string excecao, params ReadOnlySpan<string> argumentos) =>
        ErroDoModelo(excecao, "MESSAGE", argumentos);

    public ErroDeCalculo ErroGenerico(string mensagem) => ErroDoModelo("ErroGenericoValidacao", mensagem);

    public ErroDeCalculo ErroDoModelo(string excecao, string modelo, params ReadOnlySpan<string> argumentos)
    {
        var nome = excecao + "Exception";
        var (status, mensagens) = _erros.Excecoes.GetValueOrDefault(nome) ?? new Excecao(500, []);
        var texto = mensagens.GetValueOrDefault(modelo, modelo);
        var mensagem = new StringBuilder();
        var usados = 0;
        for (var i = 0; i < texto.Length; i++)
        {
            if (texto[i] == '%' && i + 1 < texto.Length && texto[i + 1] is 's' or 'd')
            {
                mensagem.Append(usados < argumentos.Length ? argumentos[usados++] : "null");
                i++;
            }
            else
            {
                mensagem.Append(texto[i]);
            }
        }

        var problema = _erros.PorExcecao.GetValueOrDefault(nome);
        return new ErroDeCalculo(
            problema?.Codigo ?? "",
            mensagem.ToString(),
            status,
            problema?.Titulo ?? ErroDeCalculo.TituloNaoPrevisto,
            problema?.Caminho ?? ErroDeCalculo.CaminhoNaoPrevisto);
    }

    public void ExigirOsErrosDe(BaseDeDados oficial)
    {
        foreach (var (nome, excecao) in oficial._erros.Excecoes)
        {
            var propria = _erros.Excecoes.GetValueOrDefault(nome)
                ?? throw BaseInvalida.Porque($"\"erros\" não tem a exceção {nome}");
            if (excecao.Mensagens.Keys.FirstOrDefault(modelo => !propria.Mensagens.ContainsKey(modelo))
                is { } ausente)
            {
                throw BaseInvalida.Porque($"a exceção {nome} não tem a mensagem {ausente}");
            }
        }

        if (oficial._erros.PorExcecao.Keys.FirstOrDefault(nome => !_erros.PorExcecao.ContainsKey(nome))
            is { } excecaoSemProblema)
        {
            throw BaseInvalida.Porque($"\"erros\" não tem o problema da exceção {excecaoSemProblema}");
        }

        if (oficial._erros.PorCodigo.Keys.FirstOrDefault(codigo => !_erros.PorCodigo.ContainsKey(codigo))
            is { } codigoAusente)
        {
            throw BaseInvalida.Porque($"\"erros\" não tem o problema de código {codigoAusente}");
        }
    }

    private static Erros LerErros(JsonElement raiz)
    {
        var erros = DocumentoDaBase.Membro(raiz, "erros", JsonValueKind.Object);
        var lidos = new Erros(new(StringComparer.Ordinal), new(StringComparer.Ordinal), new(StringComparer.Ordinal));
        foreach (var excecao in DocumentoDaBase.Membro(erros, "excecoes", JsonValueKind.Object).EnumerateObject())
        {
            lidos.Excecoes[excecao.Name] = LerExcecao(excecao.Name, excecao.Value);
        }

        var problemas = DocumentoDaBase.Membro(erros, "problemas", JsonValueKind.Array);
        foreach (var problemaNaBase in problemas.EnumerateArray())
        {
            var (nome, problema) = LerProblema(problemaNaBase);
            lidos.PorExcecao.TryAdd(nome, problema);
            lidos.PorCodigo.TryAdd(problema.Codigo, problema);
        }

        return lidos;
    }

    private static Excecao LerExcecao(string nome, JsonElement excecao)
    {
        if (excecao.ValueKind != JsonValueKind.Object
            || !excecao.TryGetProperty("status", out var lido)
            || !int.TryParse(lido.ToString(), out var status))
        {
            throw BaseInvalida.Porque($"a exceção {nome} não tem status");
        }

        return new Excecao(status, LerMensagens(nome, excecao));
    }

    private static Dictionary<string, string> LerMensagens(string nome, JsonElement excecao)
    {
        var mensagens = new Dictionary<string, string>(StringComparer.Ordinal);
        if (excecao.TryGetProperty("mensagens", out var lidas) && lidas.ValueKind == JsonValueKind.Object)
        {
            foreach (var mensagem in lidas.EnumerateObject())
            {
                if (!mensagens.TryAdd(mensagem.Name, mensagem.Value.ToString()))
                {
                    throw BaseInvalida.Porque($"a exceção {nome} tem a mensagem {mensagem.Name} repetida");
                }
            }
        }

        return mensagens;
    }

    private static ProblemaDaExcecao LerProblema(JsonElement problema)
    {
        if (problema.ValueKind != JsonValueKind.Object)
        {
            throw BaseInvalida.Porque("\"erros\" tem problema que não é um objeto");
        }

        string? Texto(string nome) =>
            problema.TryGetProperty(nome, out var lido) && lido.ValueKind == JsonValueKind.String
                ? lido.GetString()
                : null;
        return new ProblemaDaExcecao(Texto("excecao") ?? "", new Problema(
            Texto("codigo") ?? "",
            Texto("titulo") ?? ErroDeCalculo.TituloNaoPrevisto,
            Texto("caminho") ?? ErroDeCalculo.CaminhoNaoPrevisto,
            Texto("campo"),
            LerEstado(problema)));
    }

    private static EstadoDoItem? LerEstado(JsonElement problema)
    {
        if (!problema.TryGetProperty("estado", out var lido) || lido.ValueKind != JsonValueKind.String)
        {
            return null;
        }

        try
        {
            return lido.Deserialize(ContextoTipado.Oficial.EstadoDoItem);
        }
        catch (JsonException erro)
        {
            throw BaseInvalida.Porque($"\"erros\" tem estado de item desconhecido: {lido.GetString()}", erro);
        }
    }
}
