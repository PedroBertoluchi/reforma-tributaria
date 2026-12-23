using System.Text;
using System.Text.Json;

namespace Bertoluchi.ReformaTributaria;

internal sealed record Problema(string Codigo, string Titulo, string Caminho, string? Campo, string? Estado);

internal sealed partial class BaseDeDados
{
    private const string TituloPadrao = "Erro de sistema não previsto";
    private const string CaminhoPadrao = "erro-de-sistema-nao-previsto";

    private sealed record Erros(
        Dictionary<string, (int Status, Dictionary<string, string> Mensagens)> Excecoes,
        Dictionary<string, Problema> PorExcecao,
        Dictionary<string, Problema> PorCodigo);

    private readonly Lazy<Erros> _erros;

    public Problema? Problema(string codigo) => codigo.Length > 0 ? _erros.Value.PorCodigo.GetValueOrDefault(codigo) : null;

    public ErroDeCalculo CampoInvalido(string mensagem)
    {
        var problema = _erros.Value.PorExcecao["CampoInvalidoException"];
        return new ErroDeCalculo(problema.Codigo, mensagem, 400, problema.Titulo, problema.Caminho);
    }

    public ErroDeCalculo Erro(string excecao, string modelo, params string[] argumentos)
    {
        var nome = excecao + "Exception";
        var (status, mensagens) = _erros.Value.Excecoes.TryGetValue(nome, out var d) ? d : (500, []);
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

        var problema = _erros.Value.PorExcecao.GetValueOrDefault(nome);
        return new ErroDeCalculo(
            problema?.Codigo ?? "",
            mensagem.ToString(),
            status,
            problema?.Titulo ?? TituloPadrao,
            problema?.Caminho ?? CaminhoPadrao);
    }

    private Erros LerErros()
    {
        var erros = Raiz.GetProperty("erros");
        var lidos = new Erros(new(StringComparer.Ordinal), new(StringComparer.Ordinal), new(StringComparer.Ordinal));
        foreach (var e in erros.GetProperty("excecoes").EnumerateObject())
        {
            var mensagens = e.Value.TryGetProperty("mensagens", out var m) && m.ValueKind == JsonValueKind.Object
                ? m.EnumerateObject().ToDictionary(p => p.Name, p => Celula(p.Value), StringComparer.Ordinal)
                : [];
            var status = e.Value.TryGetProperty("status", out var s) && int.TryParse(Celula(s), out var n) ? n : 500;
            lidos.Excecoes[e.Name] = (status, mensagens);
        }

        foreach (var p in erros.GetProperty("problemas").EnumerateArray())
        {
            string? Dado(string nome) =>
                p.TryGetProperty(nome, out var v) && v.ValueKind == JsonValueKind.String ? v.GetString() : null;
            var problema = new Problema(
                Dado("codigo") ?? "",
                Dado("titulo") ?? TituloPadrao,
                Dado("caminho") ?? CaminhoPadrao,
                Dado("campo"),
                Dado("estado"));
            lidos.PorExcecao.TryAdd(Dado("excecao") ?? "", problema);
            lidos.PorCodigo.TryAdd(problema.Codigo, problema);
        }

        return lidos;
    }
}
