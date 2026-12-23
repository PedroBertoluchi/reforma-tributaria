using System.Text.Json;
using Bertoluchi.ReformaTributaria.Motor.SimplesNacional;

namespace Bertoluchi.ReformaTributaria;

internal static class ProblemaDeServico
{
    private const string TipoDeProblema = "http://localhost/errors/";

    public static RespostaDeServico Responder(string rota, ErroDeCalculo erro) =>
        new(erro.Status, Json.Escrever(escritor =>
    {
        escritor.WriteStartObject();
        if (CalculoDaOperacao.Atende(rota))
        {
            EscreverProblemaDoSimples(escritor, rota, erro);
        }
        else
        {
            EscreverProblema(escritor, rota, erro);
        }

        EscreverViolacoes(escritor, erro.Erros);
        escritor.WriteEndObject();
    }));

    private static void EscreverProblemaDoSimples(Utf8JsonWriter escritor, string rota, ErroDeCalculo erro)
    {
        escritor.WriteString("type", Tipo(erro));
        escritor.WriteString("title", erro.Titulo);
        escritor.WriteNumber("status", erro.Status);
        escritor.WriteString("detail", erro.Message);
        escritor.WriteString("instance", rota);
    }

    private static void EscreverProblema(Utf8JsonWriter escritor, string rota, ErroDeCalculo erro)
    {
        if (erro.Message.Length > 0)
        {
            escritor.WriteString("detail", erro.Message);
        }

        escritor.WriteString("instance", rota);
        escritor.WriteNumber("status", erro.Status);
        escritor.WriteString("title", erro.Titulo);
        escritor.WriteString("type", Tipo(erro));
    }

    private static string Tipo(ErroDeCalculo erro) =>
        erro.Caminho == ErroDeCalculo.SemTipo ? erro.Caminho : TipoDeProblema + erro.Caminho;

    private static void EscreverViolacoes(Utf8JsonWriter escritor, IReadOnlyList<Violacao> erros)
    {
        if (erros.Count == 0)
        {
            return;
        }

        escritor.WritePropertyName("errors");
        JsonSerializer.Serialize(escritor, erros, ContextoTipado.Oficial.IReadOnlyListViolacao);
    }
}
