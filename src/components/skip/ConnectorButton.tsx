import { useEffect, useState } from 'react'

import { useAuth } from '@/contexts/AuthContext'
import {
  ConnectPopupBlockedError,
  connect,
  disconnect,
  listConnectors,
  type ConnectorStatus,
} from '../../lib/skipConnectors'

/**
 * Mensagens em inglês vindas da plataforma são traduzidas aqui: nunca mostramos
 * a mensagem crua ao usuário.
 */
const traduzirErroConector = (mensagem: string): string => {
  if (/sign in to use connectors/i.test(mensagem)) {
    return 'Faça login no app para conectar sua conta Google.'
  }
  return mensagem
}

const errorText = (error: unknown) =>
  traduzirErroConector(error instanceof Error ? error.message : String(error))

/** Connect / reconnect / disconnect one toolkit for the signed-in user. */
export function ConnectorButton({
  toolkit,
  name,
  className,
  onConnected,
}: {
  toolkit: string
  name: string
  className?: string
  /** Chamado após conectar com sucesso (não ao desconectar). */
  onConnected?: () => void
}) {
  const { isAuthenticated, isLoading } = useAuth()
  const [status, setStatus] = useState<ConnectorStatus | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // The consent page, when the browser blocked opening it: offered as a link.
  const [blockedUrl, setBlockedUrl] = useState<string | null>(null)

  useEffect(() => {
    // Sem sessão restaurada a plataforma responde 401: só consulta logado.
    if (isLoading || !isAuthenticated) return
    let cancelled = false
    // Another toolkit: forget the previous one's status (the button stays
    // disabled until this one's arrives) so a click can't act on stale state.
    setStatus(null)
    setError(null)
    listConnectors()
      .then((all) => {
        if (!cancelled) setStatus(all.find((c) => c.toolkit === toolkit)?.status ?? null)
      })
      .catch((e: unknown) => {
        if (!cancelled) setError(errorText(e))
      })
    return () => {
      cancelled = true
    }
  }, [toolkit, isLoading, isAuthenticated])

  // Back from the consent window (a framed app connects in a new one): refresh
  // the status in place, without resetting it, so the button shows the change.
  useEffect(() => {
    if (isLoading || !isAuthenticated) return
    let cancelled = false
    const refresh = () => {
      listConnectors()
        .then((all) => {
          if (!cancelled) setStatus(all.find((c) => c.toolkit === toolkit)?.status ?? null)
        })
        .catch(() => {
          // The next click or load reports it; a background refresh must not.
        })
    }
    window.addEventListener('focus', refresh)
    return () => {
      cancelled = true
      window.removeEventListener('focus', refresh)
    }
  }, [toolkit, isLoading, isAuthenticated])

  const onClick = async () => {
    setBusy(true)
    setError(null)
    setBlockedUrl(null)
    try {
      if (status === 'connected') {
        await disconnect(toolkit)
        setStatus('not_connected')
      } else {
        await connect(toolkit)
        onConnected?.()
      }
    } catch (e: unknown) {
      if (e instanceof ConnectPopupBlockedError) setBlockedUrl(e.url)
      else setError(errorText(e))
    } finally {
      setBusy(false)
    }
  }

  const label = busy
    ? status === 'connected'
      ? 'Desconectando…'
      : 'Conectando…'
    : status === 'connected'
      ? `${name} conectado · Desconectar`
      : status === 'expired'
        ? `Reconectar ${name}`
        : `Conectar ${name}`

  return (
    <div className={className}>
      <button
        type="button"
        onClick={onClick}
        disabled={busy || status === null}
        aria-busy={busy}
        className="inline-flex items-center rounded-md border px-3 py-2 text-sm font-medium disabled:opacity-50"
      >
        {label}
      </button>
      {blockedUrl && (
        <a
          href={blockedUrl}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => setBlockedUrl(null)}
          className="ml-2 text-sm underline"
        >
          Abrir página de conexão
        </a>
      )}
      {error && (
        <p role="alert" className="mt-1 text-sm text-red-600">
          {error}
        </p>
      )}
    </div>
  )
}
