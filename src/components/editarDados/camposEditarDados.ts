import type { PacienteRecord } from '@/types/database'
import { parseEnderecoLegado, deveUsarEnderecoLegado } from '@/lib/enderecoLegado'

/** Anamnese inicial (respostas do pré-cadastro) — mesmas perguntas de /pre-cadastro. */
export const camposAnamneseVazios = {
  genero: '',
  motivo_procura: '',
  queixa_dor_onde: '',
  limitacoes_incomodo: '',
  tratamentos_anteriores: '',
  resultado_esperado: '',
  diagnostico_medico: '',
  atividade_fisica: '',
  frequencia_semanal: '',
  duracao_treino: '',
  controle_alimentar: '',
  quem_indicou: '',
  observacoes_formulario: '',
}

/** Dados pessoais + endereço (mesmos campos de /pre-cadastro). */
export const camposPessoaisVazios = {
  nome: '',
  cpf: '',
  data_nascimento: '',
  telefone: '',
  email: '',
  endereco_rua: '',
  endereco_numero: '',
  endereco_complemento: '',
  endereco_bairro: '',
  endereco_cidade: '',
  endereco_estado: '',
  endereco_cep: '',
  observacoes: '',
}

export type CamposAnamnese = typeof camposAnamneseVazios
export type CamposPessoais = typeof camposPessoaisVazios

/** Indica se o paciente já tem alguma resposta do formulário de cadastro inicial. */
export function temCadastroInicial(p: PacienteRecord): boolean {
  return Boolean(
    p.motivo_procura ||
    p.queixa_dor_onde ||
    p.limitacoes_incomodo ||
    p.tratamentos_anteriores ||
    p.resultado_esperado ||
    p.diagnostico_medico ||
    p.atividade_fisica ||
    p.frequencia_semanal ||
    p.duracao_treino ||
    p.controle_alimentar ||
    p.quem_indicou ||
    p.observacoes_formulario ||
    p.ficha_pre_cadastro,
  )
}

/**
 * Texto do endereço legado (campo `endereco`, livre) quando os campos
 * estruturados estão vazios — exibido para não perder o dado.
 */
export function enderecoLegadoDoPaciente(p: PacienteRecord): string {
  return deveUsarEnderecoLegado(p) ? (p.endereco || '').trim() : ''
}

/**
 * Campos de endereço iniciais do formulário: usa os estruturados; se todos
 * estiverem vazios e existir o texto legado, preenche via parse do legado
 * (caso das pacientes antigas, como a Adriana).
 */
export function inicializarEndereco(p: PacienteRecord) {
  if (!deveUsarEnderecoLegado(p)) {
    return {
      endereco_rua: p.endereco_rua || '',
      endereco_numero: p.endereco_numero || '',
      endereco_complemento: p.endereco_complemento || '',
      endereco_bairro: p.endereco_bairro || '',
      endereco_cidade: p.endereco_cidade || '',
      endereco_estado: p.endereco_estado || '',
      endereco_cep: p.endereco_cep || '',
    }
  }
  return parseEnderecoLegado(p.endereco || '')
}

/** Máscara progressiva de telefone: (DD) DDDDD-DDDD */
export const mascararTelefone = (valor: string) => {
  const raw = valor.replace(/\D/g, '').slice(0, 11)
  if (raw.length <= 2) return raw
  if (raw.length <= 6) return `(${raw.slice(0, 2)}) ${raw.slice(2)}`
  if (raw.length <= 10) return `(${raw.slice(0, 2)}) ${raw.slice(2, 6)}-${raw.slice(6)}`
  return `(${raw.slice(0, 2)}) ${raw.slice(2, 7)}-${raw.slice(7, 11)}`
}

/** Máscara progressiva de CPF: 000.000.000-00 */
export const mascararCpf = (valor: string) => {
  const raw = valor.replace(/\D/g, '').slice(0, 11)
  if (raw.length <= 3) return raw
  if (raw.length <= 6) return `${raw.slice(0, 3)}.${raw.slice(3)}`
  if (raw.length <= 9) return `${raw.slice(0, 3)}.${raw.slice(3, 6)}.${raw.slice(6)}`
  return `${raw.slice(0, 3)}.${raw.slice(3, 6)}.${raw.slice(6, 9)}-${raw.slice(9, 11)}`
}
