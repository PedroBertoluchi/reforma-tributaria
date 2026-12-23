namespace Bertoluchi.ReformaTributaria.Motor.Nomenclatura;

internal sealed record TipoDeNomenclatura(
    string Campo,
    string Nome,
    Func<BaseDeDados, Tabela<CodigoDeNomenclatura>> Codigos,
    Func<BaseDeDados, Tabela<NomenclaturaAplicavel>> Aplicaveis,
    Func<BaseDeDados, Tabela<ExcecaoDeNomenclatura>> Excecoes,
    int Tamanho)
{
    public const int DigitosDoNcm = 8;
    public const int DigitosDaNbs = 9;

    public static TipoDeNomenclatura Ncm { get; } = new(
        CamposDaEntrada.Ncm, "NCM", tabelas => tabelas.Ncm, tabelas => tabelas.NcmAplicavel,
        tabelas => tabelas.ExcecoesNcmAplicavel, DigitosDoNcm);

    public static TipoDeNomenclatura Nbs { get; } = new(
        CamposDaEntrada.Nbs, "NBS", tabelas => tabelas.Nbs, tabelas => tabelas.NbsAplicavel,
        tabelas => tabelas.ExcecoesNbsAplicavel, DigitosDaNbs);
}
