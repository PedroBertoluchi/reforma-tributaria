using System.Text;
using System.Text.Json;

namespace Bertoluchi.ReformaTributaria.Testes;

public class LimiteTestes
{
    private const int Limite = 4 * 1024 * 1024;

    private readonly Calculadora _calculadora = new();

    [Theory]
    [InlineData("base-calculo")]
    [InlineData("pedagio")]
    [InlineData("simples-nacional")]
    public void Corpo_de_ate_4_MiB_em_utf8_e_aceito(string familia)
    {
        var arquivo = Path.Combine(Conformidade.Pasta, familia, "oficiais.json");
        using var documento = JsonDocument.Parse(File.ReadAllText(arquivo));
        var caso = documento.RootElement.EnumerateArray().First(c => c.GetProperty("status").GetInt32() == 200);
        var rota = caso.GetProperty("caminho").GetString()!;
        var entrada = Conformidade.Corpo(caso.GetProperty("entrada"));
        var esperada = _calculadora.Executar(rota, entrada);
        var folga = Limite - Encoding.UTF8.GetByteCount(entrada) - "\"enchimento\":\"\",".Length;
        string Cheia(string texto) => "{\"enchimento\":\"" + texto + "\"," + entrada[1..];

        Assert.Equal(200, esperada.Status);
        Assert.Equal(esperada, _calculadora.Executar(rota, Cheia(new string('x', 600_000))));
        Assert.Equal(esperada, _calculadora.Executar(rota, Cheia(new string('x', folga))));
        Assert.Equal(400, _calculadora.Executar(rota, Cheia(new string('x', folga + 1))).Status);
        Assert.Equal(400, _calculadora.Executar(rota, Cheia(new string('é', (folga / 2) + 1))).Status);
    }

    private const string Simples = "/api/calculadora/observabilidade/simples-nacional";
    private const string Nfse = "/api/calculadora/base-calculo/base-calculo-unificada-nfse";

    private void RecusadaPor(string rota, string corpo, string detalhe)
    {
        var resposta = _calculadora.Executar(rota, corpo);
        using var documento = JsonDocument.Parse(resposta.Corpo);

        Assert.Equal(400, resposta.Status);
        Assert.Equal("JSON parse error: " + detalhe, documento.RootElement.GetProperty("detail").GetString());
    }

    private static string Vazios(int quantidade) => "[" + string.Join(",", Enumerable.Repeat("{}", quantidade)) + "]";

    [Theory]
    [InlineData("/api/calculadora/regime-geral", "itens", "Quantidade de itens acima do limite")]
    [InlineData("/api/calculadora/observabilidade/regime-geral", "itens", "Quantidade de itens acima do limite")]
    [InlineData(Simples, "itens", "Quantidade de itens acima do limite")]
    [InlineData(Simples + "/nao-assistido", "itens", "Quantidade de itens acima do limite")]
    [InlineData("/api/calculadora/pedagio", "trechos", "Quantidade de trechos acima do limite")]
    [InlineData(Nfse, "documentos", "Lista de documentos inválida")]
    public void Teto_de_2000_por_lista_e_pela_soma_das_chaves_repetidas(string rota, string nome, string detalhe)
    {
        RecusadaPor(rota, $"{{\"{nome}\":{Vazios(2001)}}}", detalhe);
        RecusadaPor(rota, $"{{\"{nome}\":{Vazios(1001)},\"{nome}\":{Vazios(1000)}}}", detalhe);
        var noTeto = _calculadora.Executar(rota, $"{{\"{nome}\":{Vazios(2000)}}}").Corpo;
        Assert.DoesNotContain(detalhe, noTeto, StringComparison.Ordinal);
    }

    [Theory]
    [InlineData("/api/calculadora/regime-geral")]
    [InlineData("/api/calculadora/pedagio")]
    [InlineData(Simples)]
    public void Corpo_acima_de_4_MiB_tem_a_mesma_mensagem(string rota)
    {
        var folga = Limite - "{\"enchimento\":\"\"}".Length;

        const string mensagem = "Corpo da requisição grande demais";

        RecusadaPor(rota, "{\"enchimento\":\"" + new string('x', folga + 1) + "\"}", mensagem);
        RecusadaPor(rota, "{\"enchimento\":\"" + new string('é', (folga / 2) + 1) + "\"}", mensagem);
    }
}
