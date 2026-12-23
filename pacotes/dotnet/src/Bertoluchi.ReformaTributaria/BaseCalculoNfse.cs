using System.Globalization;
using System.Text.Json;

namespace Bertoluchi.ReformaTributaria;

internal static class BaseCalculoNfse
{
    private const int LimiteDeDocumentos = 2000;

    private sealed record Documento(string? Tipo, DecimalExato? Valor, string? Descricao, bool Nulo = false);

    private sealed record Locacao(DecimalExato? Total, DecimalExato? Desconto, DecimalExato? Ajustes, DecimalExato? Participacao);

    private static long? Codigo(Objeto e, string campo, string tipo, int maximo)
    {
        return e.Convertido<long?>(campo, v =>
        {
            var codigo = Objeto.ConverterInteiro(v, "int", false);
            return codigo >= 1 && codigo <= maximo
                ? codigo
                : throw ErroDeCalculo.NaoPrevisto(string.Create(
                    CultureInfo.InvariantCulture,
                    $"JSON parse error: Cannot construct instance of `br.gov.serpro.rtc.api.model.input.basecalculo.enumeration.{tipo}`, problem: Código inválido para {tipo}: {codigo}"));
        });
    }

    private static string? Situacao(Objeto e) => e.Convertido<string>("situacao", static v =>
    {
        string[] valores = ["comum", "salaoParceiro", "locacao9903"];
        const string Tipo = "br.gov.serpro.rtc.api.model.input.basecalculo.enumeration.SituacaoOperacaoNfse";
        var numero = v.ValueKind == JsonValueKind.Number && v.GetRawText().AsSpan().IndexOfAny('.', 'e', 'E') < 0;
        if (!numero && v.ValueKind != JsonValueKind.String)
        {
            throw ErroDeCalculo.NaoPrevisto($"JSON parse error: Cannot deserialize value of type `{Tipo}`");
        }

        var texto = numero ? v.GetRawText() : v.GetString()!.Trim();
        var posicao = numero && texto == "-0" ? "0" : texto;
        for (var i = 0; i < valores.Length; i++)
        {
            if (i.ToString(CultureInfo.InvariantCulture) == posicao || (!numero && valores[i] == texto))
            {
                return valores[i];
            }
        }

        throw ErroDeCalculo.NaoPrevisto(
            $"JSON parse error: Cannot deserialize value of type `{Tipo}` from String \"{texto}\": not one of the values accepted for Enum class: [comum, salaoParceiro, locacao9903]");
    });

    private static Documento LerDocumento(Objeto d)
    {
        if (d.Nulo)
        {
            return new Documento(null, null, null, true);
        }

        var tipo = d.Texto("tpAjusteBC");
        if (string.IsNullOrWhiteSpace(tipo))
        {
            d.Violar("tpAjusteBC", "não deve estar em branco");
        }

        var valor = d.NaoNegativo("vAjusteAplic");
        d.Obrigatorio("vAjusteAplic", valor);
        return new Documento(tipo, valor, d.Texto("xTpAjusteBC"));
    }

    private static Locacao LerLocacao(Objeto l)
    {
        DecimalExato? Ler(string campo)
        {
            var v = l.NaoNegativo(campo);
            l.Obrigatorio(campo, v);
            return v;
        }

        return new Locacao(Ler("vTotOper"), Ler("vDescIncondTot"), Ler("somaAjustesLocImoveis"), Ler("pCopropriedade"));
    }

    public static void Calcular(Nucleo nucleo, Objeto e, Utf8JsonWriter s)
    {
        var ano = e.Inteiro("anoFatoGerador");
        var opcao = Codigo(e, "opSimpNac", "OpcaoSimplesNacional", 4);
        var regime = Codigo(e, "regApIBSCBSSN", "RegimeApuracaoIbsCbsSN", 3);
        var situacao = Situacao(e);
        e.Obrigatorio("anoFatoGerador", ano);
        e.Obrigatorio("opSimpNac", opcao);
        e.Obrigatorio("situacao", situacao);
        if (e.Total("documentos") > LimiteDeDocumentos)
        {
            throw ErroDeCalculo.NaoPrevisto("JSON parse error: Lista de documentos inválida");
        }

        var lista = e.Lista("documentos") ?? [];

        var documentos = lista.Select(LerDocumento).ToList();
        var locacao = e.Filho("locacao") is { } grupo ? LerLocacao(grupo) : null;
        var servico = e.Numero("vServ") ?? default;
        var desconto = e.Numero("vDescIncond") ?? default;
        var issqn = e.Numero("vISSQN") ?? default;
        var pis = e.Numero("vPIS") ?? default;
        var cofins = e.Numero("vCOFINS") ?? default;
        e.Validacao.Concluir();

        var emLocacao = situacao == "locacao9903";
        if (emLocacao && locacao is null)
        {
            throw nucleo.CampoInvalido("Campo locacao obrigatório quando situacao é locacao9903");
        }

        var avisos = new List<string>();
        var erros = new List<(string Codigo, string Mensagem)>();
        var optante = opcao >= 3;
        if (optante && regime is null)
        {
            erros.Add(("EXXX-REGAP", "Campo regApIBSCBSSN obrigatório para optante do Simples Nacional"));
        }

        if (opcao == 1 && regime is not null)
        {
            erros.Add(("EXXX-REGAP", "Campo regApIBSCBSSN proibido para não optante do Simples Nacional"));
        }

        if (opcao is 2 or 3 && emLocacao)
        {
            erros.Add(("EXXX-LOC-SN", "Locação de imóveis incompatível com optante do Simples Nacional"));
        }

        var validos = new List<Documento>();
        foreach (var d in documentos)
        {
            if (d.Nulo)
            {
                throw ErroDeCalculo.NaoPrevisto(
                    "Cannot invoke \"br.gov.serpro.rtc.api.model.input.basecalculo.DocumentoAjusteNfseInput.getTpAjusteBC()\" because \"doc\" is null", 500);
            }

            if (d.Tipo is not ("101" or "102" or "103" or "104" or "105" or "199" or "9"))
            {
                avisos.Add($"Tipo de ajuste '{d.Tipo}' desconhecido: documento ignorado");
            }
            else if (d.Tipo == "199" && string.IsNullOrWhiteSpace(d.Descricao))
            {
                erros.Add(("LEIAUTE-XTP", "Campo xTpAjusteBC obrigatório para tipo de ajuste 199"));
            }
            else
            {
                validos.Add(d);
            }
        }

        if (opcao == 2)
        {
            avisos.Add("E1302: Operação MEI: bases de cálculo não aplicáveis");
            if (documentos.Count > 0)
            {
                erros.Add(("E0436", "Documentos de ajuste não são permitidos para MEI"));
            }

            Escrever(s, avisos, null, null, erros);
            return;
        }

        DecimalExato Somar(bool parceiro) => emLocacao
            ? default
            : validos.Where(d => (d.Tipo == "9") == parceiro).Aggregate(DecimalExato.Zero, (t, d) => t + d.Valor!.Value);

        var ajustes = Somar(false);
        if (ajustes.Sinal > 0 && ajustes >= servico)
        {
            erros.Add(("E1534", $"Soma dos ajustes ({ajustes.ComEscala(2).TextoSimples()}) excede ou iguala o valor do serviço ({servico.ComEscala(2).TextoSimples()})"));
        }

        if (emLocacao && documentos.Count > 0)
        {
            avisos.Add("Documentos de ajuste ignorados em contexto de locação de imóveis");
        }

        if (!emLocacao && locacao is not null)
        {
            avisos.Add("Grupo locacao ignorado fora de contexto de locação de imóveis");
        }

        var vPis = ano < 2027 ? pis : default;
        var vCofins = ano < 2027 ? cofins : default;
        DecimalExato rg, sn;
        if (emLocacao)
        {
            var fator = locacao!.Participacao!.Value.MoverPontoEsquerda(2);
            sn = fator * locacao.Total!.Value - fator * locacao.Desconto!.Value;
            rg = sn - fator * locacao.Ajustes!.Value - vPis - vCofins;
        }
        else
        {
            sn = servico - desconto;
            rg = sn - ajustes - (ano < 2033 ? issqn : default) - vPis - vCofins;
        }

        var baseRg = rg.ComEscala(2);
        DecimalExato? baseSn = null;
        if (optante && regime is not null)
        {
            sn -= ajustes;
            if (situacao == "salaoParceiro" && regime != 3)
            {
                sn -= Somar(true);
            }

            baseSn = sn.ComEscala(2);
        }

        if (opcao == 4)
        {
            avisos.Add("Optante pendente: cálculo realizado com ressalva");
        }

        if (baseRg.Sinal < 0)
        {
            erros.Add(("BASE-NEGATIVA", "Base de cálculo RG negativa: " + baseRg.TextoSimples()));
        }

        if (baseSn is { Sinal: < 0 } negativa)
        {
            erros.Add(("BASE-NEGATIVA", "Base de cálculo SN negativa: " + negativa.TextoSimples()));
        }

        Escrever(s, avisos, baseRg, baseSn, erros);
    }

    private static void Escrever(
        Utf8JsonWriter s, List<string> avisos, DecimalExato? baseRg, DecimalExato? baseSn,
        List<(string Codigo, string Mensagem)> erros)
    {
        s.WriteStartObject();
        s.WriteStartArray("avisos");
        avisos.ForEach(s.WriteStringValue);
        s.WriteEndArray();
        s.Numero("baseRG", baseRg);
        s.Numero("baseSN", baseSn);
        s.WriteStartArray("erros");
        foreach (var (codigo, mensagem) in erros)
        {
            s.WriteStartObject();
            s.WriteString("codigo", codigo);
            s.WriteString("mensagem", mensagem);
            s.WriteEndObject();
        }

        s.WriteEndArray();
        s.WriteEndObject();
    }
}
