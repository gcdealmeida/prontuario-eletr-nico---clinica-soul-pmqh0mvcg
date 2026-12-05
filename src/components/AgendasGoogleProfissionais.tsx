/**
 * Agenda do Google incorporada (iframe) na página Agenda do app.
 *
 * Cada profissional tem uma agenda própria no Google (decisão da clínica),
 * compartilhada com a clínica; o ID puro fica salvo em users.google_agenda_id
 * (migration 0087). Regras de visualização:
 *  - Profissional logado vê a própria agenda (a do cadastro dele);
 *  - ADM e Secretária podem alternar entre as agendas de todos os
 *    profissionais (seletor);
 *  - Sem agenda configurada: estado vazio orientando a configurar na Gestão
 *    (ou pedir ao ADM).
 *
 * O iframe usa o embed público do Google Calendar com ctz=America/Sao_Paulo —
 * a agenda precisa estar pública/compartilhada no Google para o embed exibir.
 */
import { useEffect, useMemo, useState } from 'react'
import { CalendarOff, ExternalLink, Loader2, Settings2 } from 'lucide-react'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { useAuth } from '@/contexts/AuthContext'
import { listarUsuarios } from '@/services/gestao'
import type { UserRecord } from '@/types/database'

export const FUSO_EMBED = 'America/Sao_Paulo'

/** Monta o URL de embed do Google Calendar para um ID de agenda. */
export function urlEmbedGoogleAgenda(agendaId: string): string {
  const src = encodeURIComponent(agendaId)
  return `https://calendar.google.com/calendar/embed?src=${src}&ctz=${encodeURIComponent(FUSO_EMBED)}`
}

/**
 * Extrai o ID puro da agenda a partir do que o ADM colou: aceita o ID puro,
 * o URL de embed (param src, com %40 decodificado) ou o iframe inteiro.
 * Retorna '' quando não reconhece nada.
 */
export function normalizarIdAgendaGoogle(valor: string): string {
  const bruto = (valor || '').trim()
  if (!bruto) return ''

  // 1) Parâmetro src de um URL de embed (aceita iframe inteiro também).
  const matchSrc = bruto.match(/src=('|"|&quot;)?([^'"&\s]+)/i)
  let candidato = ''
  if (matchSrc) {
    try {
      const url = new URL(
        matchSrc[2].startsWith('http')
          ? matchSrc[2]
          : `https://calendar.google.com/calendar/embed?src=${matchSrc[2]}`,
      )
      candidato = url.searchParams.get('src') || ''
    } catch (_) {
      candidato = decodeURIComponent(matchSrc[2])
    }
  }

  // 2) URL solto com ?...src=...
  if (!candidato && bruto.includes('src=')) {
    try {
      const url = new URL(bruto.startsWith('http') ? bruto : `https://${bruto}`)
      candidato = url.searchParams.get('src') || ''
    } catch (_) {
      // segue para o fallback
    }
  }

  // 3) Já parece um ID puro (contém @ ou é um hash de calendarId).
  if (!candidato) candidato = bruto

  candidato = decodeURIComponent(candidato).trim()
  if (/^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(candidato)) return candidato
  if (/^[a-z0-9]{26}@group\.calendar\.google\.com$/i.test(candidato)) return candidato
  // IDs sem @ (ex. 'pt_brazilian#holiday@group...' cortado) não são aceitos.
  if (/^[a-z0-9_-]{5,64}$/i.test(candidato) && !candidato.includes('/')) return candidato
  return ''
}

interface Props {
  /** Se o usuário pode alternar entre as agendas de todos (ADM/Secretária). */
  podeAlternar: boolean
  /** Usuário logado (para agenda própria sem precisar carregar a lista). */
}

/**
 * Seção "Agendas Google dos profissionais": iframe de leitura da agenda
 * configurada no cadastro. Fire-and-forget de carregamento da lista —
 * falha mostra o estado vazio, nunca quebra a página Agenda.
 */
export default function AgendasGoogleProfissionais({ podeAlternar }: { podeAlternar: boolean }) {
  const { user, isAuthenticated } = useAuth()
  const [usuarios, setUsuarios] = useState<UserRecord[]>([])
  const [carregando, setCarregando] = useState(true)
  const [selecionado, setSelecionado] = useState<string>('')

  const agendaPropria = (user?.google_agenda_id || '').trim()

  useEffect(() => {
    if (!isAuthenticated) {
      setCarregando(false)
      return
    }
    let ativo = true
    ;(async () => {
      try {
        const todos = await listarUsuarios()
        if (ativo) setUsuarios(todos)
      } catch (e) {
        console.warn('[AgendasGoogle] Falha ao carregar profissionais:', e)
        if (ativo) setUsuarios([])
      } finally {
        if (ativo) setCarregando(false)
      }
    })()
    return () => {
      ativo = false
    }
  }, [isAuthenticated])

  const profissionaisComAgenda = useMemo(
    () => usuarios.filter((u) => (u.google_agenda_id || '').trim() !== ''),
    [usuarios],
  )

  // Profissional comum: trava na própria agenda (a do cadastro dele).
  // Gestor: default = própria agenda (se houver), senão a primeira da lista.
  useEffect(() => {
    if (carregando) return
    if (!podeAlternar) return
    setSelecionado((atual) => {
      if (atual && profissionaisComAgenda.some((u) => u.id === atual)) return atual
      if (agendaPropria) return user?.id || ''
      return profissionaisComAgenda[0]?.id || ''
    })
  }, [carregando, podeAlternar, agendaPropria, profissionaisComAgenda, user?.id])

  const agendaselecionado = podeAlternar
    ? profissionaisComAgenda.find((u) => u.id === selecionado)
    : undefined

  const agendaIdVisivel = podeAlternar
    ? (agendaselecionado?.google_agenda_id || '').trim()
    : agendaPropria

  const nomeVisivel = podeAlternar ? agendaselecionado?.name || '' : user?.name || ''

  if (carregando) {
    return (
      <div
        className="flex items-center gap-2 rounded-2xl border border-[#E3C89A] bg-[#FAF5EE]/70 px-4 py-6 text-xs text-[#73574A]"
        role="status"
      >
        <Loader2 className="h-4 w-4 animate-spin text-[#8C6527]" aria-hidden="true" />
        Carregando agendas Google dos profissionais…
      </div>
    )
  }

  // Estado vazio: profissional sem agenda configurada (ou clínica sem nenhuma).
  if (!agendaIdVisivel) {
    return (
      <div className="rounded-2xl border border-dashed border-[#E3C89A] bg-[#FAF5EE]/50 px-4 py-8 text-center">
        <CalendarOff className="mx-auto h-8 w-8 text-[#C9A46A]" aria-hidden="true" />
        <h3 className="mt-2 text-sm font-bold text-[#4A322A]">
          Agenda Google do profissional não configurada
        </h3>
        <p className="mx-auto mt-1 max-w-md text-xs text-[#73574A]">
          {podeAlternar
            ? 'Nenhum profissional tem agenda do Google configurada ainda. Cadastre o ID da agenda em Gestão › Usuários & Perfis › Editar usuário.'
            : 'Peça ao administrador para cadastrar o ID da sua agenda do Google em Gestão › Usuários & Perfis › Editar usuário. Depois ela aparece aqui automaticamente.'}
        </p>
      </div>
    )
  }

  return (
    <section
      aria-labelledby="titulo-agendas-google"
      className="rounded-2xl border border-[#E3C89A] bg-[#FAF5EE]/70 p-4 sm:p-5 shadow-sm"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 id="titulo-agendas-google" className="text-sm font-bold text-[#4A322A]">
            Agenda Google {nomeVisivel ? `— ${nomeVisivel}` : ''}
          </h2>
          <p className="mt-0.5 text-xs text-[#73574A]">
            {podeAlternar
              ? 'Selecione a agenda de cada profissional para ver os compromissos dela aqui dentro do app.'
              : 'Sua agenda do Google incorporada (somente leitura). Compromissos criados nela no Google aparecem aqui.'}
          </p>
        </div>

        {podeAlternar && profissionaisComAgenda.length > 0 && (
          <div className="w-full sm:w-72">
            <Label htmlFor="select-agenda-profissional" className="sr-only">
              Profissional
            </Label>
            <Select value={selecionado} onValueChange={setSelecionado}>
              <SelectTrigger id="select-agenda-profissional" className="rounded-xl w-full">
                <SelectValue placeholder="Escolher profissional" />
              </SelectTrigger>
              <SelectContent>
                {profissionaisComAgenda.map((u) => (
                  <SelectItem key={u.id} value={u.id}>
                    {u.name || u.email || u.id}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}
      </div>

      <div className="mt-3 overflow-hidden rounded-xl border border-[#E3C89A] bg-white">
        <iframe
          key={agendaIdVisivel}
          title={`Agenda Google de ${nomeVisivel || 'profissional'}`}
          src={urlEmbedGoogleAgenda(agendaIdVisivel)}
          className="block h-[480px] w-full border-0 md:h-[560px]"
          loading="lazy"
        />
      </div>

      <p className="mt-2 flex items-center gap-1 text-[11px] text-[#8C6527]">
        <ExternalLink className="h-3 w-3" aria-hidden="true" />
        Exibição oficial do Google Calendar (somente leitura), no fuso America/Sao_Paulo.
      </p>
      {podeAlternar && (
        <p className="mt-1 flex items-center gap-1 text-[11px] text-[#8C6527]">
          <Settings2 className="h-3 w-3" aria-hidden="true" />
          Configurar a agenda de um profissional: Gestão › Usuários & Perfis › Editar usuário.
        </p>
      )}
    </section>
  )
}
