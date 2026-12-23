using System.Buffers;
using System.Text;
using System.Text.Encodings.Web;
using System.Text.Json;

namespace Bertoluchi.ReformaTributaria;

internal static class Json
{
    private static readonly JsonWriterOptions Opcoes = new() { Encoder = JavaScriptEncoder.UnsafeRelaxedJsonEscaping };

    public static string Escrever(Action<Utf8JsonWriter> conteudo)
    {
        var saida = new ArrayBufferWriter<byte>();
        using (var escritor = new Utf8JsonWriter(saida, Opcoes))
        {
            conteudo(escritor);
        }

        return Encoding.UTF8.GetString(saida.WrittenSpan);
    }
}
