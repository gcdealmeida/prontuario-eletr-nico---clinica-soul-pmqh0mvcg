import pb from '@/lib/pocketbase/client'

/**
 * Lista MÍNIMA de clientes (somente id + nome) para o Registro de Atendimento.
 * Busca TODOS os pacientes ativos do banco geral via rota customizada
 * GET /backend/v1/clinica/pacientes-nomes — o Profissional vê todos os nomes sem,
 * contudo, obter acesso a prontuários ou dados clínicos de pacientes sem vínculo.
 */
export interface PacienteNomeItem {
  id: string
  nome: string
}

export async function getPacientesNomes(): Promise<PacienteNomeItem[]> {
  const res = await pb.send<{ pacientes: PacienteNomeItem[] }>(
    '/backend/v1/clinica/pacientes-nomes',
    {
      method: 'GET',
    },
  )
  return res?.pacientes ?? []
}
