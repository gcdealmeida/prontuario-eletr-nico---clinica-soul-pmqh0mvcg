/**
 * Rota customizada: GET /backend/v1/clinica/pacientes-nomes
 *
 * Exposição MÍNIMA de dados: devolve SOMENTE { id, nome } de TODOS os pacientes
 * ativos do banco geral, para qualquer usuário autenticado da clínica com acesso
 * aprovado. Motivo: o Profissional precisa ver a lista completa de clientes em
 * /atendimento (Registro de Atendimento) para registrar frequência, mesmo sem
 * vínculo em vinculos_pacientes — mas NÃO pode abrir prontuários nem dados
 * clínicos/contato de pacientes sem vínculo (regras de `pacientes` ficam intactas).
 *
 * Autorização: qualquer token válido da coleção users com access_status = approved.
 */
routerAdd('GET', '/backend/v1/clinica/pacientes-nomes', (e) => {
  const auth = e.requestInfo().auth

  if (!auth) {
    return e.unauthorizedError('Autenticação necessária.')
  }
  if (auth.getString('access_status') !== 'approved') {
    return e.forbiddenError('Acesso não aprovado pela administração.')
  }

  try {
    // status é select com valores Ativo | Inativo | Pré-cadastro: cobre "Ativo"
    // de forma robusta (case-insensitive), sem depender do valor exato.
    const registros = $app.findRecordsByFilter('pacientes', "status ~ 'Ativo'", 'nome', 0, 0)
    const pacientes = []
    for (let i = 0; i < registros.length; i++) {
      pacientes.push({
        id: registros[i].id,
        nome: registros[i].getString('nome') || '',
      })
    }
    return e.json(200, { pacientes: pacientes })
  } catch (err) {
    console.log('Erro ao listar nomes de pacientes: ' + err)
    return e.json(500, { error: 'Erro ao listar pacientes.' })
  }
})
