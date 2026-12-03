import { useEffect, useState } from 'react'
import QRScanner from './QRScanner.jsx'
import { api, hhmm, fmtHoras, recesoMarcado } from './formato.js'

const ESTADO_BADGE = {
  sin_registro: { label: 'Sin registro hoy', cls: 'bg-slate-100 text-slate-600' },
  entrada: { label: 'Entrada registrada', cls: 'bg-emerald-100 text-emerald-700' },
  en_receso: { label: 'En receso', cls: 'bg-amber-100 text-amber-700' },
  completo: { label: 'Jornada completa', cls: 'bg-blue-100 text-blue-700' },
}

const TIPOS = {
  entrada: { pregunta: 'tu ingreso' },
  receso_inicio: { pregunta: 'el inicio de tu receso', boton: 'Inicio de receso', icon: 'fa-mug-hot', cls: 'bg-amber-500 hover:bg-amber-600' },
  receso_fin: { pregunta: 'el fin de tu receso' },
  salida: { pregunta: 'tu salida', boton: 'Salida', icon: 'fa-right-from-bracket', cls: 'bg-blue-700 hover:bg-blue-800' },
}

// Hora de Perú, igual que la que registra el servidor
function Reloj() {
  const [ahora, setAhora] = useState(() => new Date())
  useEffect(() => {
    const t = setInterval(() => setAhora(new Date()), 1000)
    return () => clearInterval(t)
  }, [])
  return (
    <div className="text-center">
      <p className="text-4xl font-bold text-slate-800">
        {ahora.toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'America/Lima' })}
      </p>
      <p className="text-sm text-slate-500 mt-1 first-letter:uppercase">
        {ahora.toLocaleDateString('es-PE', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'America/Lima' })}
      </p>
    </div>
  )
}

// Pantalla del punto de marcación (tablet o celular en la entrada)
export default function Ingreso() {
  const [phase, setPhase] = useState('scan')
  const [scanKey, setScanKey] = useState(0)
  const [qrToken, setQrToken] = useState(null)
  const [trabajador, setTrabajador] = useState(null)
  const [asistencia, setAsistencia] = useState(null)
  const [estado, setEstado] = useState(null)
  const [loading, setLoading] = useState(false)
  const [msg, setMsg] = useState(null)
  const [err, setErr] = useState(null)

  const reset = () => {
    setPhase('scan'); setQrToken(null); setTrabajador(null); setAsistencia(null)
    setEstado(null); setMsg(null); setErr(null)
    setScanKey((k) => k + 1)
  }

  const handleScan = async (token) => {
    setLoading(true); setErr(null)
    try {
      const data = await api('/api/scan', { method: 'POST', body: JSON.stringify({ qrToken: token }) })
      setQrToken(token)
      setTrabajador(data.trabajador); setAsistencia(data.asistencia)
      setEstado(data.estado); setPhase('confirm')
    } catch (e) {
      setErr({ titulo: 'QR no válido', mensaje: e.message }); setPhase('error')
    } finally {
      setLoading(false)
    }
  }

  // Qué puede marcar ahora: entrada → inicio de receso (o salida si no toma receso) → fin de receso → salida
  const opciones = estado === 'sin_registro' ? ['entrada']
    : estado === 'en_receso' ? ['receso_fin']
    : estado === 'entrada' ? (asistencia?.receso_inicio ? ['salida'] : ['receso_inicio', 'salida'])
    : []

  const handleRegistrar = async (tipo) => {
    setLoading(true); setErr(null)
    try {
      const data = await api('/api/marcar', { method: 'POST', body: JSON.stringify({ qrToken, tipo }) })
      const a = data.asistencia
      setMsg({
        entrada: `Entrada registrada: ${hhmm(a.hora_entrada)}`,
        receso_inicio: `Inicio de receso: ${hhmm(a.receso_inicio)}`,
        receso_fin: `Fin de receso: ${hhmm(a.receso_fin)}`,
        salida: `Salida registrada: ${hhmm(a.hora_salida)} — ${fmtHoras(a.horas_trabajadas)}`,
      }[tipo])
      setAsistencia(data.asistencia); setPhase('done')
    } catch (e) {
      setErr({ titulo: 'No se pudo registrar', mensaje: e.message }); setPhase('error')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="flex flex-col items-center gap-7 py-4">
      <img src="/img/diway-logo.png" alt="Diway" className="h-10 sm:h-12 w-auto" />
      <Reloj />
      <div className="text-center">
        <h2 className="text-xl font-bold text-slate-800">Registro de Asistencia</h2>
        <p className="text-sm text-slate-500 mt-1">Escanea tu código QR</p>
      </div>

      {phase === 'scan' && <QRScanner key={scanKey} onScan={handleScan} />}
      {loading && phase === 'scan' && <p className="text-sm text-blue-600 animate-pulse">Verificando QR…</p>}

      {phase === 'confirm' && trabajador && (
        <div className="w-full max-w-sm bg-white rounded-2xl shadow-md border border-slate-200 overflow-hidden">
          <div className="bg-blue-700 px-5 py-4 text-white">
            <p className="font-bold text-lg">{trabajador.nombre}</p>
            <p className="text-sm text-blue-200">{trabajador.cargo || 'Sin cargo'}</p>
          </div>
          <div className="px-6 py-5 space-y-4">
            <span className={`px-3 py-1 rounded-full text-xs font-semibold ${ESTADO_BADGE[estado]?.cls}`}>
              {ESTADO_BADGE[estado]?.label}
            </span>
            {asistencia?.hora_entrada && (
              <div className="text-sm text-slate-600 space-y-0.5">
                <p>Entrada: <span className="font-semibold">{hhmm(asistencia.hora_entrada)}</span></p>
                {asistencia.receso_inicio && <p>Receso: <span className="font-semibold">{recesoMarcado(asistencia)}</span></p>}
                {asistencia.hora_salida && <p>Salida: <span className="font-semibold">{hhmm(asistencia.hora_salida)}</span></p>}
              </div>
            )}
            {estado === 'completo' ? (
              <>
                <p className="text-sm text-slate-500 italic">Jornada ya completada hoy.</p>
                <button onClick={reset} className="w-full h-10 text-sm text-slate-500 hover:text-slate-700 underline">
                  Volver
                </button>
              </>
            ) : opciones.length === 1 ? (
              // Confirmación antes de marcar: evita marcas dobles o por un escaneo accidental
              <div className="rounded-xl border border-slate-200 bg-white p-4 text-center space-y-3">
                <p className="text-base font-bold text-slate-800">
                  ¿Estás seguro de marcar {TIPOS[opciones[0]].pregunta}?
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <button onClick={reset} disabled={loading}
                    className="h-11 rounded-xl border border-slate-300 bg-white text-slate-700 font-semibold hover:bg-slate-50 transition-colors disabled:opacity-50">
                    No, cancelar
                  </button>
                  <button onClick={() => handleRegistrar(opciones[0])} disabled={loading}
                    className="h-11 rounded-xl bg-blue-700 hover:bg-blue-800 text-white font-semibold transition-colors disabled:opacity-50">
                    {loading ? 'Registrando…' : 'Sí, marcar'}
                  </button>
                </div>
              </div>
            ) : (
              // Después de la entrada: elegir entre iniciar el receso o marcar la salida
              <div className="rounded-xl border border-slate-200 bg-white p-4 text-center space-y-3">
                <p className="text-base font-bold text-slate-800">¿Qué deseas marcar?</p>
                <div className="grid grid-cols-2 gap-2">
                  {opciones.map((t) => (
                    <button key={t} onClick={() => handleRegistrar(t)} disabled={loading}
                      className={`h-12 rounded-xl text-white font-semibold transition-colors disabled:opacity-50 ${TIPOS[t].cls}`}>
                      <i className={`fa-solid ${TIPOS[t].icon} mr-2`} />{TIPOS[t].boton}
                    </button>
                  ))}
                </div>
                <button onClick={reset} disabled={loading} className="w-full h-10 text-sm text-slate-500 hover:text-slate-700 underline">
                  Cancelar
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {phase === 'done' && (
        <div className="w-full max-w-sm bg-white rounded-2xl shadow-md border border-emerald-200 overflow-hidden">
          <div className="bg-emerald-600 px-5 py-4 text-white text-center">
            <i className="fa-solid fa-circle-check text-3xl mb-1" />
            <p className="font-bold text-lg mt-1">{trabajador?.nombre}</p>
          </div>
          <div className="px-6 py-5 text-center space-y-4">
            <p className="text-emerald-700 font-semibold">{msg}</p>
            <button onClick={reset}
              className="w-full h-11 bg-blue-700 hover:bg-blue-800 text-white font-semibold rounded-xl transition-colors">
              Escanear siguiente
            </button>
          </div>
        </div>
      )}

      {phase === 'error' && (
        <div className="w-full max-w-sm bg-white rounded-2xl shadow-md border border-red-200 overflow-hidden">
          <div className="bg-red-600 px-5 py-4 text-white text-center">
            <i className="fa-solid fa-circle-xmark text-3xl" />
            <p className="font-bold mt-1">{err?.titulo}</p>
          </div>
          <div className="px-6 py-5 text-center space-y-4">
            <p className="text-sm text-red-600">{err?.mensaje}</p>
            <button onClick={reset}
              className="w-full h-11 bg-blue-700 hover:bg-blue-800 text-white font-semibold rounded-xl transition-colors">
              Volver a escanear
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
