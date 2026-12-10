import { useEffect, useState } from 'react'
import QRScanner from './QRScanner.jsx'
import { api, hhmm, recesoMarcado } from './formato.js'

const ESTADO_BADGE = {
  sin_registro: { label: 'Sin registro hoy', cls: 'bg-slate-100 text-slate-600' },
  entrada: { label: 'Entrada registrada', cls: 'bg-emerald-100 text-emerald-700' },
  en_receso: { label: 'En refrigerio', cls: 'bg-amber-100 text-amber-700' },
  completo: { label: 'Jornada completa', cls: 'bg-blue-100 text-blue-700' },
}

const TIPOS = {
  entrada: { pregunta: 'tu ingreso' },
  receso_inicio: { pregunta: 'tu salida a refrigerio' },
  receso_fin: { pregunta: 'tu regreso de refrigerio' },
  salida: { pregunta: 'el fin de tu jornada' },
}

// Hora de Perú, igual que la que registra el servidor
function Reloj() {
  const [ahora, setAhora] = useState(() => new Date())
  useEffect(() => {
    const t = setInterval(() => setAhora(new Date()), 1000)
    return () => clearInterval(t)
  }, [])
  return (
    <div className="text-right">
      <p className="text-3xl font-extrabold text-slate-900 leading-none">
        {ahora.toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'America/Lima' })}
      </p>
      <p className="text-xs text-slate-500 mt-1.5 first-letter:uppercase">
        {ahora.toLocaleDateString('es-PE', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'America/Lima' })}
      </p>
    </div>
  )
}

const PASOS = [['fa-qrcode', 'Muestra tu QR'], ['fa-hand-pointer', 'Elige qué marcar'], ['fa-check', 'Confirma']]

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

  const [horario, setHorario] = useState(null)
  const [ahora, setAhora] = useState(null)
  const [avisoJornada, setAvisoJornada] = useState(false)
  const [avisoRefrigerio, setAvisoRefrigerio] = useState(false)

  const reset = () => {
    setPhase('scan'); setQrToken(null); setTrabajador(null); setAsistencia(null)
    setEstado(null); setMsg(null); setErr(null); setAvisoJornada(false); setAvisoRefrigerio(false)
    setHorario(null); setAhora(null)
    setScanKey((k) => k + 1)
  }

  const handleScan = async (token) => {
    setLoading(true); setErr(null)
    try {
      const data = await api('/api/scan', { method: 'POST', body: JSON.stringify({ qrToken: token }) })
      setQrToken(token)
      setTrabajador(data.trabajador); setAsistencia(data.asistencia)
      setHorario(data.horario); setAhora(data.ahora)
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

  // Marcas que probablemente son un error (doble escaneo, botón equivocado): se avisa antes de registrar
  const aMin = (t) => { const [h, m] = String(t).split(':').map(Number); return h * 60 + m }
  const minutosDesde = (t) => (ahora && t ? aMin(ahora) - aMin(t) : null)
  const advertencia = (tipo) => {
    const desdeEntrada = minutosDesde(asistencia?.hora_entrada)
    const desdeRefrigerio = minutosDesde(asistencia?.receso_inicio)
    if (tipo === 'receso_inicio' && desdeEntrada !== null && desdeEntrada < 60)
      return `Marcaste tu entrada hace solo ${desdeEntrada} min (${hhmm(asistencia.hora_entrada)}). ¿Seguro que ya sales a refrigerio?`
    if (tipo === 'receso_fin' && desdeRefrigerio !== null && desdeRefrigerio < 15)
      return `Saliste a refrigerio hace solo ${desdeRefrigerio} min (${hhmm(asistencia.receso_inicio)}). ¿Seguro que ya regresaste?`
    if (tipo === 'salida' && horario?.salida && ahora && aMin(ahora) < aMin(horario.salida) - 30)
      return `Tu hora de salida hoy es ${horario.salida} y son las ${ahora}. Si terminas tu jornada ahora, ya no podrás marcar nada más hoy.`
    return null
  }

  const handleRegistrar = async (tipo) => {
    setLoading(true); setErr(null)
    try {
      const data = await api('/api/marcar', { method: 'POST', body: JSON.stringify({ qrToken, tipo }) })
      const a = data.asistencia
      setMsg({
        entrada: `Entrada registrada: ${hhmm(a.hora_entrada)}`,
        receso_inicio: `Salida a refrigerio: ${hhmm(a.receso_inicio)}`,
        receso_fin: `Regreso de refrigerio: ${hhmm(a.receso_fin)}`,
        salida: `Jornada terminada: ${hhmm(a.hora_salida)}`,
      }[tipo])
      setAsistencia(data.asistencia); setPhase('done')
    } catch (e) {
      setErr({ titulo: 'No se pudo registrar', mensaje: e.message }); setPhase('error')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="w-full max-w-md flex flex-col gap-5">
      {/* Logo y hora */}
      <header className="flex items-center justify-between gap-4 bg-white rounded-2xl border border-slate-200 shadow-sm px-5 py-4">
        <img src="/img/diway-logo.png" alt="Diway" className="h-8 sm:h-9 w-auto" />
        <Reloj />
      </header>

      {phase === 'scan' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-6">
          <div className="text-center">
            <h1 className="text-xl font-bold text-slate-900">Registro de asistencia</h1>
            <p className="text-sm text-slate-500 mt-1">Acerca tu código QR al recuadro rojo</p>
          </div>
          <QRScanner key={scanKey} onScan={handleScan} />
          {loading ? (
            <p className="text-center text-sm font-semibold text-red-600 animate-pulse">
              <i className="fa-solid fa-spinner fa-spin mr-2" />Verificando QR…
            </p>
          ) : (
            <ol className="grid grid-cols-3 gap-2 border-t border-slate-100 pt-5">
              {PASOS.map(([icono, texto], i) => (
                <li key={texto} className="flex flex-col items-center gap-2 text-center">
                  <span className="w-10 h-10 rounded-full bg-red-50 text-red-600 flex items-center justify-center">
                    <i className={`fa-solid ${icono}`} />
                  </span>
                  <span className="text-xs text-slate-600"><span className="font-bold">{i + 1}.</span> {texto}</span>
                </li>
              ))}
            </ol>
          )}
        </div>
      )}

      {phase === 'confirm' && trabajador && (
        <div className="w-full bg-white rounded-2xl shadow-md border border-slate-200 overflow-hidden">
          <div className="bg-slate-800 px-5 py-4 text-white">
            <p className="font-bold text-lg">{trabajador.nombre}</p>
            <p className="text-sm text-slate-300">{trabajador.cargo || 'Sin cargo'}</p>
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
              <div className={`rounded-xl border p-4 text-center space-y-3 ${advertencia(opciones[0]) ? 'border-amber-300 bg-amber-50' : 'border-slate-200 bg-white'}`}>
                {advertencia(opciones[0]) && (
                  <p className="text-sm text-amber-800">
                    <i className="fa-solid fa-triangle-exclamation mr-1.5 text-amber-600" />{advertencia(opciones[0])}
                  </p>
                )}
                <p className="text-base font-bold text-slate-800">
                  ¿Estás seguro de marcar {TIPOS[opciones[0]].pregunta}?
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <button onClick={reset} disabled={loading}
                    className="h-11 rounded-xl border border-slate-300 bg-white text-slate-700 font-semibold hover:bg-slate-50 transition-colors disabled:opacity-50">
                    No, cancelar
                  </button>
                  <button onClick={() => handleRegistrar(opciones[0])} disabled={loading}
                    className="h-11 rounded-xl bg-red-600 hover:bg-red-700 text-white font-semibold transition-colors disabled:opacity-50">
                    {loading ? 'Registrando…' : 'Sí, marcar'}
                  </button>
                </div>
              </div>
            ) : avisoJornada ? (
              // Terminar la jornada sin haber marcado refrigerio: confirmar, porque después ya no se puede marcar
              <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-center space-y-3">
                <i className="fa-solid fa-triangle-exclamation text-2xl text-amber-600" />
                <p className="text-base font-bold text-slate-800">¿Seguro que terminas tu jornada?</p>
                <p className="text-sm text-slate-600">
                  No has marcado tu refrigerio. Si terminas la jornada, <strong>ya no podrás marcar nada más hoy</strong>.
                </p>
                {advertencia('salida') && <p className="text-sm font-semibold text-amber-800">{advertencia('salida')}</p>}
                <div className="grid grid-cols-2 gap-2">
                  <button onClick={() => setAvisoJornada(false)} disabled={loading}
                    className="h-12 rounded-xl border border-slate-300 bg-white text-slate-700 text-sm font-semibold hover:bg-slate-50 transition-colors disabled:opacity-50">
                    No, volver
                  </button>
                  <button onClick={() => handleRegistrar('salida')} disabled={loading}
                    className="h-12 rounded-xl bg-slate-800 hover:bg-slate-900 text-white text-sm font-semibold transition-colors disabled:opacity-50">
                    {loading ? 'Registrando…' : 'Sí, terminar jornada'}
                  </button>
                </div>
              </div>
            ) : avisoRefrigerio ? (
              // Refrigerio muy poco después de la entrada: suele ser un segundo escaneo por error
              <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-center space-y-3">
                <i className="fa-solid fa-triangle-exclamation text-2xl text-amber-600" />
                <p className="text-base font-bold text-slate-800">¿Seguro que sales a refrigerio?</p>
                <p className="text-sm text-slate-600">{advertencia('receso_inicio')}</p>
                <div className="grid grid-cols-2 gap-2">
                  <button onClick={reset} disabled={loading}
                    className="h-12 rounded-xl border border-slate-300 bg-white text-slate-700 text-sm font-semibold hover:bg-slate-50 transition-colors disabled:opacity-50">
                    No, cancelar
                  </button>
                  <button onClick={() => handleRegistrar('receso_inicio')} disabled={loading}
                    className="h-12 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-sm font-semibold transition-colors disabled:opacity-50">
                    {loading ? 'Registrando…' : 'Sí, salir a refrigerio'}
                  </button>
                </div>
              </div>
            ) : (
              // Después de la entrada: refrigerio es lo habitual (botón grande); terminar jornada pide confirmación
              <div className="rounded-xl border border-slate-200 bg-white p-4 text-center space-y-3">
                <p className="text-base font-bold text-slate-800">¿Qué deseas marcar?</p>
                <button onClick={() => (advertencia('receso_inicio') ? setAvisoRefrigerio(true) : handleRegistrar('receso_inicio'))} disabled={loading}
                  className="w-full h-14 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-base font-bold transition-colors disabled:opacity-50">
                  <i className="fa-solid fa-utensils mr-2" />{loading ? 'Registrando…' : 'Salir a refrigerio'}
                </button>
                <button onClick={() => setAvisoJornada(true)} disabled={loading}
                  className="w-full h-12 rounded-xl border border-slate-300 bg-white text-slate-700 font-semibold hover:bg-slate-50 transition-colors disabled:opacity-50">
                  <i className="fa-solid fa-house mr-2" />Terminar jornada
                </button>
                <button onClick={reset} disabled={loading} className="w-full h-10 text-sm text-slate-500 hover:text-slate-700 underline">
                  Cancelar
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {phase === 'done' && (
        <div className="w-full bg-white rounded-2xl shadow-md border border-emerald-200 overflow-hidden">
          <div className="bg-emerald-600 px-5 py-4 text-white text-center">
            <i className="fa-solid fa-circle-check text-3xl mb-1" />
            <p className="font-bold text-lg mt-1">{trabajador?.nombre}</p>
          </div>
          <div className="px-6 py-5 text-center space-y-4">
            <p className="text-emerald-700 font-semibold">{msg}</p>
            <button onClick={reset}
              className="w-full h-11 bg-red-600 hover:bg-red-700 text-white font-semibold rounded-xl transition-colors">
              Escanear siguiente
            </button>
          </div>
        </div>
      )}

      {phase === 'error' && (
        <div className="w-full bg-white rounded-2xl shadow-md border border-red-200 overflow-hidden">
          <div className="bg-red-600 px-5 py-4 text-white text-center">
            <i className="fa-solid fa-circle-xmark text-3xl" />
            <p className="font-bold mt-1">{err?.titulo}</p>
          </div>
          <div className="px-6 py-5 text-center space-y-4">
            <p className="text-sm text-red-600">{err?.mensaje}</p>
            <button onClick={reset}
              className="w-full h-11 bg-red-600 hover:bg-red-700 text-white font-semibold rounded-xl transition-colors">
              Volver a escanear
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
