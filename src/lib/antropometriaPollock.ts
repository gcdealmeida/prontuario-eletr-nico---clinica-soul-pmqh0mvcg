/**
 * Cálculos da Avaliação Antropométrica (Fisioterapia).
 *
 * Equações de Pollock (densidade corporal) convertidas em % de gordura pela
 * equação de Siri: %G = (4,95 / DC − 4,50) × 100.
 *
 * - 3 dobras, homens (peitoral, abdominal, coxa):
 *   DC = 1,10938 − 0,0008267·Σ + 0,0000016·Σ² − 0,0002574·idade
 * - 3 dobras, mulheres (tricipital, suprailíaca, coxa):
 *   DC = 1,0994921 − 0,0009929·Σ + 0,0000023·Σ² − 0,0001392·idade
 * - 7 dobras, ambos os sexos (peitoral, axilar média, tricipital, subescapular,
 *   abdominal, suprailíaca, coxa):
 *   DC = 1,112 − 0,00043499·Σ + 0,00000055·Σ² − 0,00028826·idade
 *
 * Σ = soma das dobras em mm. Pollock usa apenas dobras; as circunferências são
 * registradas e exibidas, e a relação cintura/quadril é calculada à parte.
 */

export type SexoAntropometria = 'masculino' | 'feminino'
export type ProtocoloPollock = '3' | '7'

export interface CampoAntropometria {
  id: string
  label: string
}

export const DOBRAS_POLLOCK_3_HOMEM: CampoAntropometria[] = [
  { id: 'peitoral', label: 'Peitoral' },
  { id: 'abdominal', label: 'Abdominal' },
  { id: 'coxa', label: 'Coxa' },
]

export const DOBRAS_POLLOCK_3_MULHER: CampoAntropometria[] = [
  { id: 'tricipital', label: 'Tricipital' },
  { id: 'suprailiaca', label: 'Suprailíaca' },
  { id: 'coxa', label: 'Coxa' },
]

export const DOBRAS_POLLOCK_7: CampoAntropometria[] = [
  { id: 'peitoral', label: 'Peitoral' },
  { id: 'axilar_media', label: 'Axilar média' },
  { id: 'tricipital', label: 'Tricipital' },
  { id: 'subescapular', label: 'Subescapular' },
  { id: 'abdominal', label: 'Abdominal' },
  { id: 'suprailiaca', label: 'Suprailíaca' },
  { id: 'coxa', label: 'Coxa' },
]

export const CIRCUNFERENCIAS_ANTROPOMETRIA: CampoAntropometria[] = [
  { id: 'pescoco', label: 'Pescoço' },
  { id: 'cintura', label: 'Cintura' },
  { id: 'quadril', label: 'Quadril' },
  { id: 'braco', label: 'Braço relaxado' },
  { id: 'antebraco', label: 'Antebraço' },
  { id: 'coxa', label: 'Coxa proximal' },
  { id: 'panturrilha', label: 'Panturrilha' },
]

/** Dobras exigidas pelo protocolo escolhido (3 dobras depende do sexo). */
export function dobrasDoProtocolo(
  sexo: SexoAntropometria,
  protocolo: ProtocoloPollock,
): CampoAntropometria[] {
  if (protocolo === '7') return DOBRAS_POLLOCK_7
  return sexo === 'feminino' ? DOBRAS_POLLOCK_3_MULHER : DOBRAS_POLLOCK_3_HOMEM
}

/** Converte texto digitado (aceita vírgula) em número positivo; senão null. */
export function numeroAntropometria(valor: string | undefined | null): number | null {
  if (valor === undefined || valor === null) return null
  const texto = String(valor).trim().replace(',', '.')
  if (!texto) return null
  const n = Number(texto)
  return Number.isFinite(n) && n > 0 ? n : null
}

/** Formata número para exibição em português (vírgula decimal). */
export function formatarNumeroAntropometria(valor: number, casas = 1): string {
  return valor.toFixed(casas).replace('.', ',')
}

export type ResultadoPollock =
  | {
      ok: true
      faltando: string[]
      somaDobras: number
      densidade: number
      percentualGordura: number
    }
  | { ok: false; faltando: string[] }

export function calcularPollock(params: {
  sexo?: string
  protocolo?: string
  idade?: string
  dobras?: Record<string, string>
}): ResultadoPollock {
  const sexo: SexoAntropometria | null =
    params.sexo === 'feminino' ? 'feminino' : params.sexo === 'masculino' ? 'masculino' : null
  const protocolo: ProtocoloPollock = params.protocolo === '3' ? '3' : '7'
  const idade = numeroAntropometria(params.idade)

  const faltando: string[] = []
  if (!sexo) faltando.push('Sexo')
  if (idade === null) faltando.push('Idade')

  const campos = dobrasDoProtocolo(sexo ?? 'masculino', protocolo)
  const valores = campos.map((c) => numeroAntropometria(params.dobras?.[c.id]))
  campos.forEach((c, i) => {
    if (valores[i] === null) faltando.push(`Dobra ${c.label}`)
  })

  if (faltando.length > 0 || !sexo || idade === null) {
    return { ok: false, faltando }
  }

  const soma = valores.reduce<number>((acc, v) => acc + (v ?? 0), 0)
  let densidade: number
  if (protocolo === '7') {
    densidade = 1.112 - 0.00043499 * soma + 0.00000055 * soma * soma - 0.00028826 * idade
  } else if (sexo === 'feminino') {
    densidade = 1.0994921 - 0.0009929 * soma + 0.0000023 * soma * soma - 0.0001392 * idade
  } else {
    densidade = 1.10938 - 0.0008267 * soma + 0.0000016 * soma * soma - 0.0002574 * idade
  }

  const percentualGordura = (4.95 / densidade - 4.5) * 100
  return { ok: true, faltando: [], somaDobras: soma, densidade, percentualGordura }
}
