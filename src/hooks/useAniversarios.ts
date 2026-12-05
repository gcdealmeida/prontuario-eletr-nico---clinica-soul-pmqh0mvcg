import { useState, useEffect, useCallback } from 'react'
import pb from '@/lib/pocketbase/client'
import type { PacienteRecord } from '@/types/database'

/**
 * Aniversários de pacientes para a Agenda interna (Parte 1).
 * Derivados ao vivo de `pacientes.data_nascimento` (dia + mês), repetindo todo
 * ano: pacientes novos com nascimento preenchido aparecem automaticamente,
 * sem migração nem passo extra. Visível para todos os perfis com acesso à
 * Agenda (profissional, adm, admin, secretaria) — sem filtro por vínculo.
 */

export interface AniversarioDoDia {
  paciente_id: string
  nome: string
  /** "MM-DD" do nascimento, para casar com o dia exibido. */
  chave_dia: string
}

const MESES = [
  'janeiro',
  'fevereiro',
  'março',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
  'setembro',
  'outubro',
  'novembro',
  'dezembro',
]

/** Chave de dia+mês "MM-DD" de uma data (local, sem fuso cruzado). */
export function chaveDiaMes(d: Date): string {
  const mm = String(d.getMonth() + 1).padStart(2, '0')
  const dd = String(d.getDate()).padStart(2, '0')
  return `${mm}-${dd}`
}

/** Extrai "MM-DD" de uma data de nascimento em texto ("YYYY-MM-DD..."). */
function chaveDeNascimento(bruto: unknown): string | null {
  if (typeof bruto !== 'string') return null
  const m = bruto.match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (!m) return null
  return `${m[2]}-${m[3]}`
}

/** "29-02" casando bem com 28/02 e 1º/03 em anos sem 29 de fevereiro. */
export function chavesEquivalentes(chaveNascimento: string, chaveDia: string): boolean {
  if (chaveNascimento === chaveDia) return true
  if (chaveNascimento === '02-29' && chaveDia === '02-28') return true
  if (chaveNascimento === '02-29' && chaveDia === '03-01') return true
  return false
}

/** Rotulo do dia para o card: "5 de março". */
export function rotuloDiaAniversario(d: Date): string {
  return `${d.getDate()} de ${MESES[d.getMonth()]}`
}

export function useAniversarios() {
  const [pacientes, setPacientes] = useState<PacienteRecord[]>([])
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState<string | null>(null)

  const carregar = useCallback(async () => {
    try {
      setCarregando(true)
      // Campos mínimos: só o que a Agenda precisa para os cartões de aniversário.
      const res = await pb.collection('pacientes').getList<PacienteRecord>(1, 500, {
        filter: "data_nascimento != ''",
        fields: 'id,nome,data_nascimento',
        sort: 'nome',
      })
      setPacientes(res.items)
      setErro(null)
    } catch (e: unknown) {
      console.error('[Aniversarios] Falha ao carregar nascimentos:', e)
      setErro('Não foi possível carregar os aniversários dos pacientes.')
    } finally {
      setCarregando(false)
    }
  }, [])

  useEffect(() => {
    carregar()
    // Paciente novo/editado (nascimento) atualiza os cartões na hora.
    const cleanup = pb.collection('pacientes').subscribe('*', () => {
      carregar()
    })
    return () => {
      cleanup.catch(() => undefined)
    }
  }, [carregar])

  const aniversariosPorDia = new Map<string, AniversarioDoDia[]>()
  for (const p of pacientes) {
    const chave = chaveDeNascimento(p.data_nascimento)
    if (!chave) continue
    const lista = aniversariosPorDia.get(chave) ?? []
    lista.push({
      paciente_id: p.id,
      nome: p.nome || 'Paciente',
      chave_dia: chave,
    })
    aniversariosPorDia.set(chave, lista)
  }

  /**
   * Aniversários que caem em um dia específico (dia+mês, todo ano).
   * Ordena por nome para leitura estável.
   */
  const aniversariosDoDia = useCallback(
    (dia: Date): AniversarioDoDia[] => {
      const alvo = chaveDiaMes(dia)
      const encontrados: AniversarioDoDia[] = []
      for (const [chave, lista] of aniversariosPorDia) {
        if (chavesEquivalentes(chave, alvo)) encontrados.push(...lista)
      }
      return encontrados.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
    },
    // Map reconstruído a cada render a partir de `pacientes`.
    [pacientes],
  )

  return { aniversariosDoDia, carregando, erro, recarregar: carregar }
}
