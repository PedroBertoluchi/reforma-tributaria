using System.Globalization;
using System.Text.Json;
using Bertoluchi.ReformaTributaria.Motor.BaseDeCalculo;

namespace Bertoluchi.ReformaTributaria.Motor.RegimeGeral;

internal static class LeituraDaOperacao
{
    public static EntradaLida Ler(ObjetoDeEntrada entrada)
    {
        var emissao = entrada.DataHora(CamposDaEntrada.DataHoraDoFatoGerador);
        var alternativa = entrada.DataHora(CamposDaEntrada.DataHoraDeEmissao);
        entrada.Obrigatorio(CamposDaEntrada.Id, entrada.Texto(CamposDaEntrada.Id));
        entrada.Obrigatorio(CamposDaEntrada.Versao, entrada.Texto(CamposDaEntrada.Versao));
        var municipio = entrada.Inteiro(CamposDaEntrada.Municipio, longo: true);
        entrada.Faixa(CamposDaEntrada.Municipio, municipio, 0, 9_999_999);
        entrada.Obrigatorio(CamposDaEntrada.Municipio, municipio);
        var uf = entrada.Texto(CamposDaEntrada.Uf);
        if (uf is not null && uf.Length != 2)
        {
            entrada.Recusar(CamposDaEntrada.Uf, "tamanho deve ser entre 2 e 2");
        }

        var tipoDocumento = entrada.Inteiro(CamposDaEntrada.TipoDeDocumento);
        entrada.Faixa(CamposDaEntrada.TipoDeDocumento, tipoDocumento, 1, 999);
        var compra = LerCompra(entrada);
        var itens = LerItens(entrada);
        var operacao = new OperacaoLida
        {
            Data = (emissao ?? alternativa) is { } dataHora ? DataIso.Texto(dataHora.Data) : null,
            Municipio = municipio ?? 0,
            Uf = uf,
            TipoDocumento = tipoDocumento,
            Compra = compra,
            Itens = [.. itens.Select(lido => lido.Item)],
        };
        return new EntradaLida(operacao, entrada.Validacao, itens);
    }

    private static CompraInformada? LerCompra(ObjetoDeEntrada entrada)
    {
        if (entrada.Filho(CamposDaEntrada.CompraGovernamental) is not { } grupo)
        {
            return null;
        }

        var ente = LerOpcao(grupo, CamposDaEntrada.EnteGovernamental, "TipoEnteGovernamental", 6);
        if (ente is null)
        {
            var caminho = $"{CamposDaEntrada.CompraGovernamental}.{CamposDaEntrada.EnteGovernamental}";
            entrada.Recusar(caminho, "não deve ser nulo");
        }

        var tipo = LerOpcao(grupo, CamposDaEntrada.TipoDeOperacaoGovernamental, "TipoOperacaoGovernamental", 5);
        return new CompraInformada(ente, tipo);
    }

    private static byte? LerOpcao(ObjetoDeEntrada grupo, string nome, string classe, byte maximo) =>
        grupo.Converter<byte?>(nome, lido => ConverterOpcao(lido, classe, maximo));

    private static byte ConverterOpcao(JsonElement lido, string classe, byte maximo)
    {
        var enumeracao = "br.gov.serpro.rtc.api.model.input.calculadora.enumeration." + classe;
        var texto = lido.ValueKind switch
        {
            JsonValueKind.String => ConversaoDeValor.Aparar(lido.GetString()!),
            JsonValueKind.Number when lido.GetRawText().AsSpan().IndexOfAny('.', 'e', 'E') < 0 => lido.GetRawText(),
            _ => throw ErroDeCalculo.DeLeitura($"Cannot deserialize value of type `{enumeracao}`"),
        };
        for (byte opcao = 1; opcao <= maximo; opcao++)
        {
            if (opcao.ToString(CultureInfo.InvariantCulture) == texto)
            {
                return opcao;
            }
        }

        var aceitos = string.Join(
            ", ", Enumerable.Range(1, maximo).Select(aceita => aceita.ToString(CultureInfo.InvariantCulture)));
        throw ErroDeCalculo.DeLeitura(
            $"Cannot deserialize value of type `{enumeracao}` from String \"{texto}\": "
            + $"not one of the values accepted for Enum class: [{aceitos}]");
    }

    private static List<ItemLido> LerItens(ObjetoDeEntrada entrada)
    {
        if (entrada.Total(CamposDaEntrada.Itens) > Nucleo.LimiteDeItens)
        {
            throw ErroDeCalculo.DeLeitura("Quantidade de itens acima do limite");
        }

        var informados = entrada.Lista(CamposDaEntrada.Itens);
        var itens = new List<ItemLido>();
        if (informados is null || informados.Count == 0)
        {
            entrada.Recusar(CamposDaEntrada.Itens, "não deve estar vazio");
            return itens;
        }

        foreach (var informado in informados)
        {
            var proprio = informado with { Prefixo = "", Validacao = new Validacao() };
            var item = informado.Nulo
                ? new ItemCalculavel { Codigos = new CodigoTributario("", ""), Nulo = true }
                : LerItem(proprio);
            itens.Add(new ItemLido(item, informado.Elemento, proprio.Validacao.Violacoes));
        }

        return itens;
    }

    private static ItemCalculavel LerItem(ObjetoDeEntrada objeto)
    {
        var numero = objeto.Inteiro(CamposDaEntrada.Numero);
        objeto.Faixa(CamposDaEntrada.Numero, numero, 1, 9_999_999);
        objeto.Obrigatorio(CamposDaEntrada.Numero, numero);
        var seletivo = objeto.Filho(CamposDaEntrada.ImpostoSeletivo) is { } grupoSeletivo
            ? LerSeletivo(grupoSeletivo)
            : null;
        var regular = objeto.Filho(CamposDaEntrada.TributacaoRegular) is { } grupoRegular
            ? LerCodigos(grupoRegular)
            : null;
        var aliquotas = objeto.Filho(CamposDaEntrada.AliquotasNominais) is { } grupoAliquotas
            ? LerAliquotas(grupoAliquotas)
            : null;
        var componentes = objeto.Filho(CamposDaEntrada.ComponentesDaBase) is { } grupoBase
            ? LerComponentes(grupoBase)
            : null;
        var quantidade = objeto.Numero(CamposDaEntrada.Quantidade);
        objeto.Digitos(CamposDaEntrada.Quantidade, quantidade, 11, 4);
        return new ItemCalculavel
        {
            Numero = numero ?? 0,
            Ncm = objeto.Texto(CamposDaEntrada.Ncm),
            Nbs = objeto.Texto(CamposDaEntrada.Nbs),
            Codigos = LerCodigos(objeto),
            BaseCalculo = LerValor(objeto, CamposDaEntrada.BaseDeCalculo, 13, 2),
            Quantidade = quantidade,
            Unidade = objeto.Texto(CamposDaEntrada.Unidade),
            Seletivo = seletivo,
            Regular = regular,
            Componentes = componentes,
            Aliquotas = aliquotas,
        };
    }

    private static SeletivoInformado LerSeletivo(ObjetoDeEntrada grupo)
    {
        var baseDeCalculo = LerValor(grupo, CamposDaEntrada.BaseDeCalculo, 13, 2);
        grupo.Obrigatorio(CamposDaEntrada.BaseDeCalculo, baseDeCalculo);
        return new SeletivoInformado(
            LerCodigos(grupo),
            baseDeCalculo,
            LerValor(grupo, CamposDaEntrada.Quantidade, 11, 4),
            grupo.Texto(CamposDaEntrada.Unidade),
            LerValor(grupo, CamposDaEntrada.ImpostoInformado, 13, 2));
    }

    private static CodigoTributario LerCodigos(ObjetoDeEntrada objeto) =>
        new(LerCodigo(objeto, CamposDaEntrada.Cst, 3), LerCodigo(objeto, CamposDaEntrada.Classificacao, 6));

    private static string LerCodigo(ObjetoDeEntrada objeto, string nome, int tamanho)
    {
        var lido = objeto.Texto(nome);
        objeto.Obrigatorio(nome, lido);
        if (lido is not null)
        {
            if (lido.Length == 0 || lido.AsSpan().IndexOfAnyExceptInRange('0', '9') >= 0)
            {
                objeto.Recusar(nome, "Informar somente dígitos");
            }

            objeto.Tamanho(nome, lido, tamanho);
        }

        return lido ?? "";
    }

    private static DecimalExato? LerValor(ObjetoDeEntrada objeto, string nome, int inteiros, int casas)
    {
        var lido = objeto.NaoNegativo(nome);
        objeto.Digitos(nome, lido, inteiros, casas);
        return lido;
    }

    private static DecimalExato? LerAliquota(ObjetoDeEntrada objeto, string nome)
    {
        var lido = LerValor(objeto, nome, 3, 4);
        if (lido is { } percentual && percentual.CompareTo((DecimalExato)100) > 0)
        {
            objeto.Recusar(nome, "deve ser menor que ou igual a 100.00");
        }

        return lido;
    }

    private static AliquotasDeSimulacao LerAliquotas(ObjetoDeEntrada grupo)
    {
        var cbs = LerAliquota(grupo, CamposDaEntrada.Cbs);
        var estadual = LerAliquota(grupo, CamposDaEntrada.IbsEstadual);
        var municipal = LerAliquota(grupo, CamposDaEntrada.IbsMunicipal);
        var seletivo = grupo.Filho(CamposDaEntrada.ImpostoSeletivo);
        return new AliquotasDeSimulacao(
            cbs,
            estadual,
            municipal,
            seletivo is { } comAdValorem ? LerAliquota(comAdValorem, CamposDaEntrada.AdValorem) : null,
            seletivo is { } comAdRem ? LerAdRem(comAdRem) : null);
    }

    private static DecimalExato? LerAdRem(ObjetoDeEntrada objeto)
    {
        var lido = objeto.Numero(CamposDaEntrada.AdRem);
        if (lido is { Sinal: < 0 })
        {
            objeto.Recusar(CamposDaEntrada.AdRem, "deve ser maior que ou igual a 0.00");
        }

        return lido;
    }

    private static List<Componente>? LerComponentes(ObjetoDeEntrada grupo)
    {
        var informados = new List<Componente>();
        foreach (var campo in BaseUnificada.Campos)
        {
            if (grupo.NaoNegativo(campo) is { } lido)
            {
                informados.Add(new Componente(campo, lido));
            }
        }

        return informados.Count > 0 ? informados : null;
    }
}
