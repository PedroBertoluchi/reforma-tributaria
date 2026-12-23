using System.Text;
using System.Text.Json;
using Bertoluchi.ReformaTributaria;

var calculadora = new Calculadora();
var utf8 = new UTF8Encoding(false);
using var entrada = new StreamReader(Console.OpenStandardInput(), utf8);
using var saida = new StreamWriter(Console.OpenStandardOutput(), utf8) { NewLine = "\n" };
while (entrada.ReadLine() is { } linha)
{
    using var caso = JsonDocument.Parse(linha);
    var rota = caso.RootElement.GetProperty("rota").GetString()!;
    var corpo = caso.RootElement.GetProperty("entrada").GetString()!;
    RespostaDeServico resposta;
    try
    {
        resposta = calculadora.Executar(rota, corpo);
    }
#pragma warning disable CA1031
    catch (Exception erro)
#pragma warning restore CA1031
    {
        resposta = new RespostaDeServico(0, erro.GetType().Name + ": " + erro.Message);
    }

    saida.WriteLine(JsonSerializer.Serialize(new { status = resposta.Status, corpo = resposta.Corpo }));
}
