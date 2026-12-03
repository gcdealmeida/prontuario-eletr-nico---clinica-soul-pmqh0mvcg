/**
 * Deriva os valores iniciais de peso, altura e idade da Avaliação Antropométrica
 * (Fisioterapia) a partir dos dados já presentes na tela — a anamnese da Etapa 1
 * (Dados Iniciais e Identificação) e a data da avaliação. Não consulta o banco:
 * tudo já está em memória em NovaAvaliacao.
 */
import { calcularIdadeNaData } from '@/components/fisioterapia/Etapa1Anamnese'

export interface DadosIniciaisAntropometria {
  /** Idade em anos completos (texto numérico), fonte: Etapa 1. */
  idade?: string
  /** Peso em kg, fonte: anamnese da Etapa 1. */
  peso_kg?: string
  /** Altura em cm (a anamnese guarda em metros; convertido aqui). */
  altura_cm?: string
}

const normalizarData = (v?: string | null): string => {
  if (!v) return ''
  const s = String(v).trim()
  return s.length >= 10 ? s.substring(0, 10) : s
}

/**
 * Idade em ANOS (texto numérico) para o cálculo de Pollock.
 * calcularIdadeNaData devolve "78 anos", "11 meses" ou "Recém-nascido";
 * as equações usam anos completos — abaixo de 1 ano não há pré-preenchimento.
 */
export const extrairAnosParaPollock = (idadeTexto: string): string => {
  const match = idadeTexto.match(/^(\d+)\s*ano/)
  return match ? match[1] : ''
}

export function dadosIniciaisAntropometria(
  formData?: Record<string, any> | null,
  paciente?: { data_nascimento?: string } | null,
): DadosIniciaisAntropometria {
  const anamnese = (formData?.anamnese_detalhada || {}) as Record<string, any>
  const res: DadosIniciaisAntropometria = {}

  // Idade: mesma fonte da Etapa 1 — data de nascimento × data da avaliação.
  const dataNasc =
    normalizarData(anamnese.data_nascimento) || normalizarData(paciente?.data_nascimento)
  const dataRef =
    typeof formData?.data_avaliacao === 'string' && formData.data_avaliacao
      ? formData.data_avaliacao
      : undefined
  res.idade = extrairAnosParaPollock(calcularIdadeNaData(dataNasc, dataRef)) || undefined

  // Peso (kg): direto da anamnese da Etapa 1.
  const peso = String(anamnese.peso ?? '').trim()
  if (peso) res.peso_kg = peso.replace(',', '.')

  // Altura: a anamnese guarda em METROS; a antropometria trabalha em CM.
  const alturaTexto = String(anamnese.altura ?? '')
    .trim()
    .replace(',', '.')
  if (alturaTexto) {
    const n = Number(alturaTexto)
    if (Number.isFinite(n) && n > 0) {
      res.altura_cm = n <= 3 ? String(Math.round(n * 100 * 10) / 10) : String(n)
    } else {
      res.altura_cm = alturaTexto
    }
  }

  return res
}
