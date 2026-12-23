using System.Text.Json;

namespace Bertoluchi.ReformaTributaria.Testes;

public class RegressaoTestes
{
    [Fact]
    public void Vetores_de_regressao()
    {
        var arquivo = Path.Combine(Conformidade.Pasta, "regressao", "casos.json");
        using var documento = JsonDocument.Parse(File.ReadAllText(arquivo));
        var calculadora = new Calculadora();
        var falhas = new List<string>();
        foreach (var caso in documento.RootElement.EnumerateArray())
        {
            var entrada = caso.GetProperty("entrada");
            var resposta = calculadora.Executar(
                caso.GetProperty("rota").GetString()!,
                entrada.ValueKind == JsonValueKind.String ? entrada.GetString()! : entrada.GetRawText());
            using var obtido = JsonDocument.Parse(resposta.Corpo);
            if (resposta.Status != caso.GetProperty("status").GetInt32()
                || !Conformidade.MesmoCorpo(caso.GetProperty("saida"), obtido.RootElement))
            {
                falhas.Add($"{caso.GetProperty("nome")}: {resposta.Status} {resposta.Corpo}");
            }
        }

        Assert.True(documento.RootElement.GetArrayLength() > 0 && falhas.Count == 0, string.Join('\n', falhas));
    }
}
