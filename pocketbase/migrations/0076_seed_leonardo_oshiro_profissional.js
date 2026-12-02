/**
 * 0076 — Cria o usuário profissional Leonardo Oshiro (oeducador@gmail.com).
 *
 * Segue o padrão das migrations 0017/0018 (seed de Vicky Brisque):
 * - conta auth em _pb_users_auth_ com email verificado
 * - role 'professional' (legado reconhecido como Profissional por src/lib/roles.ts)
 * - access_status 'approved' (fluxo user_access_lifecycle exige aprovação)
 * - approved_at / approved_by preenchidos (como na aprovação manual da UI)
 * - log de auditoria em access_logs
 *
 * Idempotente: se o e-mail já existir, apenas garante os campos acima.
 */
migrate(
  (app) => {
    const email = 'oeducador@gmail.com'
    const name = 'Leonardo Oshiro'
    const role = 'profissional'
    const accessStatus = 'approved'
    const password = 'Oeducador1234'
    const nowIso = new Date().toISOString()

    const usersCol = app.findCollectionByNameOrId('_pb_users_auth_')

    let record = null
    try {
      record = app.findAuthRecordByEmail('_pb_users_auth_', email)
    } catch (_) {
      // Registro não existe ainda
      record = new Record(usersCol)
    }

    record.setEmail(email)
    record.setPassword(password)
    record.setVerified(true)
    record.set('name', name)
    record.set('role', role)
    record.set('access_status', accessStatus)
    record.set('approved_at', nowIso)
    record.set('approved_by', 'gcdealmeida@gmail.com')

    app.save(record)
    console.log('Usuário profissional Leonardo Oshiro provisionado com sucesso.')

    // Log de auditoria em access_logs
    try {
      const logsCol = app.findCollectionByNameOrId('access_logs')
      const logRec = new Record(logsCol)
      logRec.set('user_id', record.id)
      logRec.set('user_email', email)
      logRec.set('user_name', name)
      logRec.set('action', 'access_approved')
      logRec.set('actor_id', record.id)
      logRec.set('actor_email', 'gcdealmeida@gmail.com')
      logRec.set(
        'details',
        'Conta profissional Leonardo Oshiro provisionada e aprovada (role profissional).',
      )
      app.save(logRec)
    } catch (err) {
      console.log('Aviso ao registrar log de auditoria: ' + err)
    }
  },
  (app) => {
    try {
      const record = app.findAuthRecordByEmail('_pb_users_auth_', 'oeducador@gmail.com')
      app.delete(record)
    } catch (_) {}
  },
)
