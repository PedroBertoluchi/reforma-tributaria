namespace Bertoluchi.ReformaTributaria.Motor.RegimeGeral;

internal sealed class CalculoDoItem
{
    private readonly ContextoDaOperacao _contexto;
    private readonly Classificador _classificador;
    private readonly PreparacaoDoItem _preparacao;
    private readonly SelecaoDeTratamentos _selecao;
    private readonly CalculoDoImpostoSeletivo _seletivo;
    private readonly CalculoDaParcela _parcela;
    private readonly RedacaoDaMemoria _memoria;
    private readonly MontagemDoIbsCbs _montagem;

    public CalculoDoItem(ContextoDaOperacao contexto)
    {
        var porNomenclatura = new AliquotasPorNomenclatura(contexto);
        var conferencia = new ConferenciaDeNomenclatura(contexto);
        var resolucao = new ResolucaoDeAliquota(contexto, porNomenclatura);
        _contexto = contexto;
        _classificador = new Classificador(contexto);
        _preparacao = new PreparacaoDoItem(contexto);
        _memoria = new RedacaoDaMemoria(contexto);
        _seletivo = new CalculoDoImpostoSeletivo(contexto, _classificador, porNomenclatura, _memoria);
        _selecao = new SelecaoDeTratamentos(contexto, _classificador, conferencia, _seletivo);
        _parcela = new CalculoDaParcela(contexto, _classificador, resolucao);
        _montagem = new MontagemDoIbsCbs(new RedistribuicaoDaCompra(contexto));
    }

    public ComContribuicao<TributosDoItem> Calcular(ItemCalculavel informado)
    {
        var item = _preparacao.Preparar(informado);
        var exigeGrupo = ConferirSituacaoEAliquotas(item);
        var tratamentos = _selecao.Selecionar(item);
        _contexto.ExigirRedutor();
        var seletivo = _seletivo.Apurar(item, tratamentos.Seletivo);
        var apuradas = _parcela.CalcularPorTributo(new PedidoDeParcela(
            item,
            tratamentos.Classificacao,
            tratamentos.Tratamento,
            seletivo?.Valor ?? default,
            tratamentos.Desoneracao is not null));
        var ibsCbs = MontarIbsCbsDoItem(item, tratamentos, exigeGrupo ? apuradas : null);
        var tributos = new TributosDoItem { IS = seletivo?.Grupo, IBSCBS = ibsCbs.Saida };
        return new(tributos, ibsCbs.Contribuicao with { Seletivo = seletivo?.Valor });
    }

    private bool ConferirSituacaoEAliquotas(ItemCalculavel item)
    {
        var tabelas = _contexto.Tabelas;
        var cst = item.Codigos.Cst;
        var situacao = _classificador.SituacaoDoCst(cst, Tributo.Cbs) ?? throw tabelas.Erro(
            "SituacaoTributariaNaoEncontrada", cst, _contexto.Data, NomeDoImposto.CbsIbs);
        var exigeGrupo = situacao.ExigeGrupoIbsCbs;
        var aliquotas = item.Aliquotas;
        if (Vigencia.AntesDasAliquotasNominais(_contexto.Data))
        {
            if (aliquotas?.AlgumaDoGrupoInformada == true
                || (Vigencia.AntesDaCobranca(_contexto.Data) && aliquotas?.AlgumaDoSeletivoInformada == true))
            {
                throw tabelas.Erro("AliquotasNominaisInformadasIndevidamente");
            }
        }
        else if (exigeGrupo
            && (aliquotas?.Cbs is null || aliquotas.IbsEstadual is null || aliquotas.IbsMunicipal is null))
        {
            throw tabelas.Erro("AliquotasNominaisNaoInformadas");
        }

        return exigeGrupo;
    }

    private ComContribuicao<IbsCbs> MontarIbsCbsDoItem(
        ItemCalculavel item, Tratamentos tratamentos, PorTributo<Parcela>? parcelas)
    {
        var daMemoria = tratamentos.Desoneracao
            ?? new ClassificacaoComTratamento(tratamentos.Classificacao, tratamentos.Tratamento);
        var memorias = new MemoriaDosTributos
        {
            Cbs = _memoria.DoTributo(daMemoria, parcelas?.Cbs, item),
            IbsUF = _memoria.DoTributo(daMemoria, parcelas?.IbsUf, item),
            IbsMun = _memoria.DoTributo(daMemoria, parcelas?.IbsMun, item),
        };
        var monofasia = parcelas is null ? null : MontagemDaMonofasia.Montar(parcelas);
        var ibsCbs = monofasia is null && parcelas is not null ? _montagem.Montar(item, parcelas) : null;
        var grupo = new IbsCbs
        {
            CST = item.Codigos.Cst,
            CClassTrib = item.Codigos.Classificacao,
            GIBSCBS = ibsCbs?.Saida,
            GIBSCBSMono = monofasia?.Saida,
            MemoriaCalculo = memorias,
        };
        return new(grupo, monofasia?.Contribuicao ?? ibsCbs?.Contribuicao ?? new Totais());
    }
}
