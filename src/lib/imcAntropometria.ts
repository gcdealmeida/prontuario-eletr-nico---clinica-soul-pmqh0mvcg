/**
 * Cálculo e classificação do IMC (Índice de Massa Corporal) da Avaliação
 * Antropométrica da Fisioterapia.
 *
 * IMC = peso (kg) / altura (m)², com peso informado em kg e altura em cm.
 * Classificação conforme a OMS, em português do Brasil.
 */

import { numeroAntropometria } from '@/lib/antropometriaPollock'

export interface ResultadoIMC {
  /** IMC calculado (kg/m²), com a altura convertida para metros. */
  valor: number
  /** Classificação padrão da OMS, em português. */
  classificacao: string
}

/** Classificação da OMS para um IMC já calculado. */
export function classificarIMC(imc: number): string {
  if (imc < 18.5) return 'Abaixo do peso'
  if (imc < 25) return 'Peso normal'
  if (imc < 30) return 'Sobrepeso'
  if (imc < 35) return 'Obesidade grau I'
  if (imc < 40) return 'Obesidade grau II'
  return 'Obesidade grau III'
}

/**
 * Calcula o IMC a partir do peso (kg) e da altura (cm) — aceita os textos dos
 * campos (com vírgula decimal). Retorna null quando qualquer dado está vazio,
 * zerado ou inválido, para o componente exibir campo vazio sem NaN/Infinity.
 */
export function calcularIMC(
  pesoKg: string | undefined | null,
  alturaCm: string | undefined | null,
): ResultadoIMC | null {
  const peso = numeroAntropometria(pesoKg)
  const alturaCmNum = numeroAntropometria(alturaCm)
  if (peso === null || alturaCmNum === null) return null

  const alturaM = alturaCmNum / 100
  if (!Number.isFinite(alturaM) || alturaM <= 0) return null

  const imc = peso / (alturaM * alturaM)
  if (!Number.isFinite(imc) || imc <= 0) return null

  return { valor: imc, classificacao: classificarIMC(imc) }
}
