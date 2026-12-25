using System.Text;
using System.Text.Json;

namespace Bertoluchi.ReformaTributaria.Motor.SimplesNacional;

internal static class LeitorDaOperacao
{
    private const string Pacote = "br.gov.serpro.rtc.api.simplesnacional.";
    private static readonly string[] Numerais = ["I", "II", "III", "IV", "V"];

    public static OperacaoInformada Ler(string corpo, bool assistido)
    {
        var (metodo, classe) = assistido
            ? ("calcularTributosSimplesNacional", "OperacaoSimplesInput")
            : ("calcularTributosSimplesNacionalNaoAssistido", "OperacaoSimplesNaoAssistidaInput");
        var tipo = Pacote + "model.input." + classe;
        var ausente = LeituraDoCorpo.CorpoAusente(
            $"org.springframework.http.ResponseEntity<{Pacote}model.output.ObservabilidadeSimplesDomain> "
                + $"{Pacote}controller.SimplesNacionalController.{metodo}({tipo})");
        if (LeituraDoCorpo.AcimaDoLimite(corpo))
        {
            throw ErroDeCalculo.DeLeitura("Corpo da requisição grande demais");
        }

        if (string.IsNullOrWhiteSpace(corpo))
        {
            throw ausente;
        }

        var leitor = new Utf8JsonReader(
            Encoding.UTF8.GetBytes(corpo), new JsonReaderOptions { MaxDepth = LeituraDoCorpo.LimiteDeProfundidade });
        using var documento = JsonDocument.ParseValue(ref leitor);
        var raiz = documento.RootElement;
        return raiz.ValueKind switch
        {
            JsonValueKind.Object => LerOperacao(raiz, assistido),
            JsonValueKind.Null => throw ausente,
            _ => throw LeituraDoCorpo.RaizInvalida(raiz, tipo),
        };
    }

    private static OperacaoInformada LerOperacao(JsonElement objeto, bool assistido)
    {
        if (ObjetoDeEntrada.Total(objeto, CamposDoSimples.Itens) > Nucleo.LimiteDeItens)
        {
            throw ErroDeCalculo.DeLeitura("Quantidade de itens acima do limite");
        }

        var itens = LerItens(objeto);
        var efetivas = !assistido && LerObjeto(objeto, CamposDoSimples.AliquotasEfetivas) is { } linha
            ? LerEfetivas(linha)
            : null;
        return new OperacaoInformada
        {
            Id = LerTexto(objeto, CamposDoSimples.Id),
            Versao = LerTexto(objeto, CamposDoSimples.Versao),
            Data = LerTexto(objeto, CamposDoSimples.Data),
            TpDoc = LerTexto(objeto, CamposDoSimples.TipoDeDocumento),
            Crt = LerTexto(objeto, CamposDoSimples.Crt),
            TpRegime = LerTexto(objeto, CamposDoSimples.TipoDeRegime),
            OpSimpNac = LerTexto(objeto, CamposDoSimples.SituacaoDoSimples),
            RegApIbsCbs = LerTexto(objeto, CamposDoSimples.RegimeDoIbsCbs),
            RegApTrib = LerTexto(objeto, CamposDoSimples.RegimeDosTributos),
            TpEnteGov = LerTexto(objeto, CamposDoSimples.EnteGovernamental),
            Efetivas = efetivas,
            Itens = itens,
        };
    }

    private static List<ItemInformado>? LerItens(JsonElement objeto)
    {
        var lista = ObjetoDeEntrada.Converter<JsonElement?>(objeto, CamposDoSimples.Itens, static valor =>
            valor.ValueKind == JsonValueKind.Array
                ? valor
                : throw Invalido("java.util.ArrayList", CamposDoSimples.Itens));
        return lista?.EnumerateArray().Select(item => item.ValueKind switch
        {
            JsonValueKind.Null => new ItemInformado { Nulo = true },
            JsonValueKind.Object => LerItem(item),
            _ => throw Invalido("java.lang.Object", CamposDoSimples.Itens),
        }).ToList();
    }

    private static ItemInformado LerItem(JsonElement objeto)
    {
        var numero = (int?)new ObjetoDeEntrada(objeto, "", new Validacao()).Inteiro(CamposDoSimples.Numero);
        return new ItemInformado
        {
            Numero = numero,
            Atividade = LerTexto(objeto, CamposDoSimples.Atividade),
            Classificacao = LerTexto(objeto, CamposDoSimples.Classificacao),
            BaseCalculo = LerTexto(objeto, CamposDoSimples.BaseDeCalculo),
            Seletivo = LerTexto(objeto, CamposDoSimples.Seletivo),
            Ncm = LerComApelido(objeto, CamposDoSimples.Ncm, CamposDoSimples.ApelidoDoNcm),
            Nbs = LerComApelido(objeto, CamposDoSimples.Nbs, CamposDoSimples.ApelidoDaNbs),
            AliquotaIbs = LerTexto(objeto, CamposDoSimples.AliquotaDoIbs),
            AliquotaCbs = LerTexto(objeto, CamposDoSimples.AliquotaDaCbs),
            TribIssqn = LerTexto(objeto, CamposDoSimples.TributacaoDoIss),
            TpRetIssqn = LerTexto(objeto, CamposDoSimples.RetencaoDoIss),
            TpBm = LerTexto(objeto, CamposDoSimples.BeneficioDoIss),
        };
    }

    private static EfetivasInformadas LerEfetivas(JsonElement objeto)
    {
        var fatorR = LerLogico(objeto, CamposDoSimples.FatorR);
        var impedimento = LerLogico(objeto, CamposDoSimples.Impedimento) == true;
        var anexos = new List<AnexoInformado>();
        foreach (var numeral in Numerais)
        {
            if (LerObjeto(objeto, CamposDoSimples.PrefixoDoAnexo + numeral) is not { } anexo)
            {
                continue;
            }

            var semRedistribuicao = AnexoInformado.RedistribuiIss(numeral)
                && LerObjeto(anexo, CamposDoSimples.SemRedistribuicaoDoIss) is { } par
                    ? LerPar(par)
                    : null;
            anexos.Add(new AnexoInformado(numeral, LerPar(anexo), semRedistribuicao));
        }

        return new EfetivasInformadas(fatorR, impedimento, anexos);
    }

    private static ParInformado LerPar(JsonElement objeto) =>
        new(LerTexto(objeto, CamposDoSimples.AliquotaDaCbs), LerTexto(objeto, CamposDoSimples.AliquotaDoIbs));

    private static ErroDeCalculo Invalido(string tipo, string nome) =>
        ErroDeCalculo.DeLeitura($"Cannot deserialize value of type `{tipo}` ({nome})");

    private static string? LerTexto(JsonElement objeto, string nome) =>
        ObjetoDeEntrada.Converter<string>(objeto, nome, valor => valor.ValueKind switch
        {
            JsonValueKind.String => valor.GetString(),
            JsonValueKind.Number or JsonValueKind.True or JsonValueKind.False => valor.GetRawText(),
            _ => throw Invalido("java.lang.String", nome),
        });

    private static string? LerComApelido(JsonElement objeto, string nome, string apelido)
    {
        string? ultimo = null;
        foreach (var propriedade in objeto.EnumerateObject())
        {
            if (propriedade.NameEquals(nome) || propriedade.NameEquals(apelido))
            {
                ultimo = propriedade.Name;
            }
        }

        return ultimo is null ? null : LerTexto(objeto, ultimo);
    }

    private static JsonElement? LerObjeto(JsonElement objeto, string nome) =>
        ObjetoDeEntrada.Converter<JsonElement?>(objeto, nome, valor =>
            valor.ValueKind == JsonValueKind.Object ? valor : throw Invalido("java.lang.Object", nome));

    private static bool? LerLogico(JsonElement objeto, string nome) =>
        ObjetoDeEntrada.Converter<bool?>(objeto, nome, valor => valor.ValueKind switch
        {
            JsonValueKind.True => true,
            JsonValueKind.False => false,
            JsonValueKind.Number when EhInteiro(valor.GetRawText()) =>
                valor.GetRawText().AsSpan().IndexOfAnyInRange('1', '9') >= 0,
            JsonValueKind.String => LogicoEscrito(valor.GetString()!, nome),
            _ => throw Invalido("java.lang.Boolean", nome),
        });

    private static bool EhInteiro(string numero) => numero.AsSpan().IndexOfAny('.', 'e', 'E') < 0;

    private static bool? LogicoEscrito(string texto, string nome) => Texto.Aparar(texto) switch
    {
        "" or "null" => null,
        "true" or "True" or "TRUE" => true,
        "false" or "False" or "FALSE" => false,
        _ => throw Invalido("java.lang.Boolean", nome),
    };
}
