namespace Bertoluchi.ReformaTributaria.Motor.SimplesNacional;

internal sealed record CodigoInformado(TipoDeCodigo Tipo, string Valor);

internal sealed record CodigosDoItem(string? Ncm, string? Nbs)
{
    public static CodigosDoItem Ler(string? ncm, string? nbs) => new(Preenchido(ncm), Preenchido(nbs));

    public string? CodigoDe(TipoDeCodigo tipo) => tipo == NomenclaturaDoSimples.Ncm ? Ncm : Nbs;

    public FalhaDeNomenclatura? CriticarEstrutura(BaseDeDados tabelas, string data)
    {
        if (this is { Ncm: not null, Nbs: not null })
        {
            return new FalhaDeNomenclatura(
                FalhasDoSimples.NcmENbsSimultaneos,
                NomenclaturaDoSimples.Ncm.Campo,
                "Não é permitido informar NCM e NBS simultaneamente para um item");
        }

        return Informados().Select(ForaDoFormato).FirstOrDefault(falha => falha is not null)
            ?? Informados()
                .Select(codigo => Inexistente(tabelas, codigo, data))
                .FirstOrDefault(falha => falha is not null);
    }

    private IEnumerable<CodigoInformado> Informados()
    {
        if (Ncm is not null)
        {
            yield return new CodigoInformado(NomenclaturaDoSimples.Ncm, Ncm);
        }

        if (Nbs is not null)
        {
            yield return new CodigoInformado(NomenclaturaDoSimples.Nbs, Nbs);
        }
    }

    private static string? Preenchido(string? codigo) => string.IsNullOrEmpty(codigo) ? null : codigo;

    private static FalhaDeNomenclatura? ForaDoFormato(CodigoInformado codigo)
    {
        var (tipo, valor) = codigo;
        return valor.Length == tipo.Tamanho && valor.AsSpan().IndexOfAnyExceptInRange('0', '9') < 0
            ? null
            : new FalhaDeNomenclatura(FalhasDoSimples.CodigoMalFormado, tipo.Campo,
                $"O {tipo.Nome} deve conter exclusivamente {Texto.DoNumero(tipo.Tamanho)} dígitos ASCII, "
                    + "sem espaços ou símbolos.");
    }

    private static FalhaDeNomenclatura? Inexistente(BaseDeDados tabelas, CodigoInformado codigo, string data)
    {
        var (tipo, valor) = codigo;
        return tipo.Nomenclatura.Codigos(tabelas).Vigente(valor, data) is not null
            ? null
            : new FalhaDeNomenclatura(
                tipo.NaoEncontrado, tipo.Campo, $"{tipo.Nome} de código {valor} não encontrada para a data {data}");
    }
}
