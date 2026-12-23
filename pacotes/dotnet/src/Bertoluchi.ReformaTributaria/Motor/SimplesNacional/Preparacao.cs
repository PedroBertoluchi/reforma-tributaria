namespace Bertoluchi.ReformaTributaria.Motor.SimplesNacional;

internal sealed class Preparacao
{
    private readonly BaseDeDados _tabelas;
    private readonly Catalogo _catalogo;
    private readonly OperacaoInformada _operacao;
    private readonly RecusasDaOperacao _recusas;
    private readonly ConferenciaDaOperacao _conferencia;
    private readonly ConferenciaDoRegime _regime;

    public Preparacao(BaseDeDados tabelas, Catalogo catalogo, OperacaoInformada operacao)
    {
        _tabelas = tabelas;
        _catalogo = catalogo;
        _operacao = operacao;
        _recusas = new RecusasDaOperacao(catalogo);
        _conferencia = new ConferenciaDaOperacao(tabelas, catalogo, operacao, _recusas);
        _regime = new ConferenciaDoRegime(operacao, _recusas);
    }

    public IReadOnlyList<Violacao> Erros => _recusas.Erros;

    public Contexto? Assistida()
    {
        _conferencia.ConferirIdentificacao();
        var data = _conferencia.LerData();
        var documento = _conferencia.LerDocumento(data);
        _regime.ConferirAssistida();
        _conferencia.ConferirEnte();
        _conferencia.ConferirItens();
        if (data is null
            || documento is null
            || Texto.InteiroInformado(_operacao.Crt) is not { } crt
            || Erros.Count > 0)
        {
            return null;
        }

        var informado = new RegimeInformado { Crt = crt, TpRegime = crt == 3 ? 2 : null };
        if (RegimeVigente(CamposDoSimples.Crt, informado, data) is not { } apuracao)
        {
            _regime.RecusarSemParametrizacao(data);
            return null;
        }

        if (!LerCompra(data, out var compra))
        {
            return null;
        }

        return new Contexto
        {
            Tabelas = _tabelas,
            Catalogo = _catalogo,
            Data = data,
            TpDoc = documento.TpDoc,
            Regime = apuracao,
            Compra = compra,
            TipoDoDocumento = TipoVigente(documento.Cadastro, data),
            AdmiteSeletivo = true,
            Informadas = true,
        };
    }

    public Contexto? NaoAssistida()
    {
        _conferencia.ConferirIdentificacao();
        var data = _conferencia.LerData();
        _conferencia.ConferirEnte();
        _conferencia.ConferirItens();
        var documento = _conferencia.LerDocumento(data);
        if (documento is not null)
        {
            _regime.ConferirVocabulario(documento.Cadastro);
            _conferencia.ConferirQuantidadeDeItens(documento.Cadastro);
        }

        if (data is null || documento is null || Erros.Count > 0)
        {
            return null;
        }

        var vocabulario = documento.Cadastro.Vocabulario;
        var informado = LerRegimeInformado();
        if (RegimeVigente(vocabulario, informado, data) is not { } apuracao)
        {
            _regime.RecusarForaDoEscopo(vocabulario, informado, data);
            return null;
        }

        if (!LerCompra(data, out var compra) || !LerLinha(apuracao, out var linha))
        {
            return null;
        }

        return new Contexto
        {
            Tabelas = _tabelas,
            Catalogo = _catalogo,
            Data = data,
            TpDoc = documento.TpDoc,
            Regime = apuracao,
            Compra = compra,
            TipoDoDocumento = TipoVigente(documento.Cadastro, data),
            Vocabulario = vocabulario,
            AdmiteSeletivo = documento.Cadastro.AdmiteSeletivo,
            Casas = documento.Cadastro.CasasDaAliquota,
            Linha = linha,
            Fatos = apuracao.CalculaTributos ? FatosDoRegime(informado) : new Dictionary<string, int>(),
            Avisos = Avisar(apuracao, informado, vocabulario, linha),
        };
    }

    private RegimeInformado LerRegimeInformado() => new()
    {
        Crt = Texto.InteiroInformado(_operacao.Crt),
        TpRegime = Texto.InteiroInformado(_operacao.TpRegime),
        OpSimpNac = Texto.InteiroInformado(_operacao.OpSimpNac),
        RegApIbsCbs = Texto.InteiroInformado(_operacao.RegApIbsCbs),
        RegApTrib = Texto.InteiroInformado(_operacao.RegApTrib),
    };

    private static Dictionary<string, int> FatosDoRegime(RegimeInformado informado)
    {
        var fatos = new Dictionary<string, int>(StringComparer.Ordinal);
        fatos.Anotar(CamposDoSimples.Crt, informado.Crt);
        fatos.Anotar(CamposDoSimples.RegimeDoIbsCbs, informado.RegApIbsCbs);
        fatos.Anotar(CamposDoSimples.RegimeDosTributos, informado.RegApTrib);
        return fatos;
    }

    private bool LerLinha(RegimeDeApuracao apuracao, out LinhaDeAliquotas? linha)
    {
        linha = null;
        if (!apuracao.CalculaTributos)
        {
            return true;
        }

        if (_operacao.Efetivas is not { } efetivas)
        {
            _recusas.Recusar(FalhasDoSimples.LinhaDeAliquotasAusente, CamposDoSimples.AliquotasEfetivas,
                "A linha de alíquotas efetivas do contribuinte (aliquotasEfetivas) é obrigatória "
                    + "no cálculo não assistido quando o regime calcula tributos.");
            return false;
        }

        linha = LinhaDeAliquotas.Ler(efetivas, _recusas);
        return linha is not null;
    }

    private static List<string> Avisar(
        RegimeDeApuracao apuracao, RegimeInformado informado, string vocabulario, LinhaDeAliquotas? linha)
    {
        var avisos = new List<string>();
        if (linha is not null && apuracao.GeraIbs == linha.Impedimento)
        {
            avisos.Add($"Regime de apuração {apuracao.Codigo} ({informado.Descrever(vocabulario)}) "
                + "diverge do indicador de impedimento por sublimite da linha de alíquotas "
                + $"({(linha.Impedimento ? "true" : "false")})");
        }

        if (informado is { RegApIbsCbs: 2, RegApTrib: 1 })
        {
            avisos.Add("regApIBSCBSSN 2 (excesso de sublimite) com regApTribSN 1: incoerente \u2014 "
                + "quem excede o sublimite tem o ISS fora do Simples Nacional");
        }

        return avisos;
    }

    private RegimeDeApuracao? RegimeVigente(string vocabulario, RegimeInformado informado, string data)
    {
        var enquadramento = Catalogo.Recente(_catalogo.Tabelas.Enquadramentos.Vigentes(data)
            .Where(candidato => candidato.Vocabulario == vocabulario
                && Enquadra(candidato, informado)
                && ApuracaoDe(candidato, data) is not null));
        return enquadramento is null ? null : ApuracaoDe(enquadramento, data);
    }

    private static bool Enquadra(EnquadramentoDeRegime enquadramento, RegimeInformado informado) =>
        enquadramento.Crt == informado.Crt
        && enquadramento.TpRegime == informado.TpRegime
        && enquadramento.OpSimpNac == informado.OpSimpNac
        && enquadramento.RegApIbsCbs == informado.RegApIbsCbs;

    private RegimeDeApuracao? ApuracaoDe(EnquadramentoDeRegime enquadramento, string data) =>
        _catalogo.Tabelas.Regimes.Vigentes(data)
            .FirstOrDefault(regime => regime.Id == enquadramento.RegimeDeApuracaoId);

    private TipoDeDocumento? TipoVigente(DocumentoDoSimples documento, string data) =>
        _tabelas.TiposDfe.Todas.Vigentes(data).FirstOrDefault(tipo => tipo.Id == documento.TipoDeDocumentoId);

    private bool LerCompra(string data, out CompraDoEnte? compra)
    {
        compra = null;
        if (Texto.InteiroInformado(_operacao.TpEnteGov) is not { } ente)
        {
            return true;
        }

        if (ente == CompraDoEnte.Uniao)
        {
            compra = new CompraDoEnte(ente, DecimalExato.Zero);
            return true;
        }

        if (Catalogo.Recente(_catalogo.Tabelas.Transicoes.Vigentes(data)) is not { } transicao)
        {
            _recusas.Recusar(FalhasDoSimples.TransicaoSemParametrizacao, CamposDoSimples.EnteGovernamental,
                $"Não há parametrização de transição de compra governamental vigente para a data '{data}'.");
            return false;
        }

        compra = new CompraDoEnte(ente, transicao.Fator);
        return true;
    }
}
