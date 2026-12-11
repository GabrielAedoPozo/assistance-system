import { useEffect, useState } from 'react'
import QRScanner from './QRScanner.jsx'
import { api, hhmm } from './formato.js'

// Cada marcación con su nombre grande, color e ícono propios, para que se entienda de un vistazo.
// fondo = color sólido (ícono, botón); suave/borde/texto = versión clara para los bloques
const ACCIONES = {
  entrada: {
    titulo: 'ENTRADA', detalle: 'Empiezas tu jornada', icono: 'fa-right-to-bracket', boton: 'Marcar entrada', hecho: 'Entrada registrada',
    fondo: 'bg-emerald-600', hover: 'hover:bg-emerald-700', suave: 'bg-emerald-50', borde: 'border-emerald-200', texto: 'text-emerald-700',
  },
  receso_inicio: {
    titulo: 'INICIO DE REFRIGERIO', detalle: 'Sales a almorzar', icono: 'fa-utensils', boton: 'Marcar inicio de refrigerio', hecho: 'Inicio de refrigerio registrado',
    fondo: 'bg-amber-500', hover: 'hover:bg-amber-600', suave: 'bg-amber-50', borde: 'border-amber-200', texto: 'text-amber-700',
  },
  receso_fin: {
    titulo: 'FIN DE REFRIGERIO', detalle: 'Regresas de almorzar', icono: 'fa-door-open', boton: 'Marcar fin de refrigerio', hecho: 'Fin de refrigerio registrado',
    fondo: 'bg-sky-600', hover: 'hover:bg-sky-700', suave: 'bg-sky-50', borde: 'border-sky-200', texto: 'text-sky-700',
  },
  salida: {
    titulo: 'SALIDA', detalle: 'Terminas tu jornada del día', icono: 'fa-house', boton: 'Marcar salida', hecho: 'Salida registrada',
    fondo: 'bg-slate-800', hover: 'hover:bg-slate-900', suave: 'bg-slate-50', borde: 'border-slate-200', texto: 'text-slate-800',
  },
}

// Orden del día y el campo donde queda cada marca
const PASOS_DIA = [['entrada', 'Entrada', 'hora_entrada'], ['receso_inicio', 'Inicio refrigerio', 'receso_inicio'], ['receso_fin', 'Fin refrigerio', 'receso_fin'], ['salida', 'Salida', 'hora_salida']]

const MINUTOS_ENTRE_MARCAS = 5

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

// Línea del día: qué ya marcó (con hora), qué toca ahora y qué falta, unidos por una línea fina
function LineaDelDia({ asistencia, siguiente }) {
  return (
    <ol className="relative grid grid-cols-4">
      <span className="absolute top-3 left-[12.5%] right-[12.5%] h-px bg-slate-200" aria-hidden="true" />
      {PASOS_DIA.map(([tipo, texto, campo]) => {
        const hora = asistencia?.[campo]
        const actual = tipo === siguiente
        return (
          <li key={tipo} className="relative flex flex-col items-center text-center gap-1">
            <span className={`w-6 h-6 rounded-full flex items-center justify-center text-[10px] ${
              hora ? 'bg-emerald-500 text-white' : actual ? `${ACCIONES[tipo].fondo} text-white` : 'bg-white border border-slate-200 text-slate-300'}`}>
              <i className={`fa-solid ${hora ? 'fa-check' : ACCIONES[tipo].icono}`} />
            </span>
            <span className={`text-[11px] leading-tight ${actual ? 'font-semibold text-slate-900' : hora ? 'text-slate-600' : 'text-slate-400'}`}>{texto}</span>
            <span className={`text-[11px] h-3.5 ${hora ? 'font-semibold text-slate-700' : 'text-slate-400'}`}>{hora ? hhmm(hora) : actual ? 'ahora' : ''}</span>
          </li>
        )
      })}
    </ol>
  )
}

const PASOS = [['fa-qrcode', 'Muestra tu QR'], ['fa-eye', 'Mira qué vas a marcar'], ['fa-check', 'Confirma']]

// Pantalla del punto de marcación (tablet o celular en la entrada)
export default function Ingreso() {
  const [phase, setPhase] = useState('scan')
  const [scanKey, setScanKey] = useState(0)
  const [qrToken, setQrToken] = useState(null)
  const [trabajador, setTrabajador] = useState(null)
  const [asistencia, setAsistencia] = useState(null)
  const [estado, setEstado] = useState(null)
  const [loading, setLoading] = useState(false)
  const [hecho, setHecho] = useState(null)
  const [err, setErr] = useState(null)

  const [horario, setHorario] = useState(null)
  const [ahora, setAhora] = useState(null)
  const [sinRefrigerio, setSinRefrigerio] = useState(false)

  const reset = () => {
    setPhase('scan'); setQrToken(null); setTrabajador(null); setAsistencia(null)
    setEstado(null); setHecho(null); setErr(null); setSinRefrigerio(false)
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

  // Lo que toca marcar ahora: entrada → inicio de refrigerio → fin de refrigerio → salida
  const siguiente = estado === 'sin_registro' ? 'entrada'
    : estado === 'en_receso' ? 'receso_fin'
    : estado === 'entrada' ? (asistencia?.receso_inicio ? 'salida' : 'receso_inicio')
    : null
  // Quien no toma refrigerio puede marcar su salida directamente (con aviso)
  const accion = sinRefrigerio ? 'salida' : siguiente

  const aMin = (t) => { const [h, m] = String(t).split(':').map(Number); return h * 60 + m }
  const minutosDesde = (t) => (ahora && t ? aMin(ahora) - aMin(t) : null)

  // Doble escaneo: si su última marca fue hace menos de 5 min, no se ofrece marcar nada (el servidor también lo bloquea)
  const ultima = [...PASOS_DIA].reverse().find(([, , campo]) => asistencia?.[campo])
  const recienMarcado = ultima && minutosDesde(asistencia[ultima[2]]) < MINUTOS_ENTRE_MARCAS

  // Marcas que probablemente son un error: se avisa antes de registrar
  const advertencia = (tipo) => {
    const desdeEntrada = minutosDesde(asistencia?.hora_entrada)
    if (tipo === 'receso_inicio' && desdeEntrada !== null && desdeEntrada < 60)
      return `Marcaste tu entrada hace solo ${desdeEntrada} min. ¿Seguro que ya sales a refrigerio?`
    if (tipo === 'salida' && horario?.salida && ahora && aMin(ahora) < aMin(horario.salida) - 30)
      return `Tu hora de salida hoy es ${horario.salida} y son las ${ahora}. Después de marcar la salida ya no podrás marcar nada más hoy.`
    if (tipo === 'salida' && !asistencia?.receso_inicio)
      return 'No has marcado tu refrigerio. Después de marcar la salida ya no podrás marcar nada más hoy.'
    return null
  }

  const handleRegistrar = async (tipo) => {
    setLoading(true); setErr(null)
    try {
      const data = await api('/api/marcar', { method: 'POST', body: JSON.stringify({ qrToken, tipo }) })
      const a = data.asistencia
      setHecho({ tipo, hora: hhmm({ entrada: a.hora_entrada, receso_inicio: a.receso_inicio, receso_fin: a.receso_fin, salida: a.hora_salida }[tipo]) })
      setAsistencia(a); setPhase('done')
    } catch (e) {
      setErr({ titulo: 'No se registró', mensaje: e.message }); setPhase('error')
    } finally {
      setLoading(false)
    }
  }

  const A = accion && ACCIONES[accion]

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
        <div className="w-full bg-white rounded-2xl shadow-sm border border-slate-200 p-5 sm:p-6 space-y-5">
          <div className="text-center">
            <p className="text-lg font-bold text-slate-900 leading-tight">{trabajador.nombre}</p>
            <p className="text-sm text-slate-500">{trabajador.cargo || 'Sin cargo'}</p>
          </div>
          <LineaDelDia asistencia={asistencia} siguiente={recienMarcado ? null : accion} />

          {estado === 'completo' ? (
            // Ya marcó todo
            <div className="space-y-4">
              <div className="rounded-2xl bg-slate-50 border border-slate-200 px-4 py-6 text-center">
                <span className="mx-auto w-12 h-12 rounded-full bg-emerald-500 text-white flex items-center justify-center text-lg">
                  <i className="fa-solid fa-check" />
                </span>
                <p className="mt-3 text-xl font-extrabold text-slate-900">Ya marcaste todo hoy</p>
                <p className="text-sm text-slate-500 mt-1">Tu jornada de hoy está completa.</p>
              </div>
              <button onClick={reset} className="w-full h-12 rounded-xl bg-slate-800 hover:bg-slate-900 text-white font-semibold transition-colors">Listo</button>
            </div>
          ) : recienMarcado ? (
            // Doble escaneo: acaba de marcar, no se ofrece nada
            <div className="space-y-4">
              <div className={`rounded-2xl border ${ACCIONES[ultima[0]].suave} ${ACCIONES[ultima[0]].borde} px-4 py-6 text-center`}>
                <span className={`mx-auto w-12 h-12 rounded-full ${ACCIONES[ultima[0]].fondo} text-white flex items-center justify-center text-lg`}>
                  <i className="fa-solid fa-check" />
                </span>
                <p className="mt-3 text-xs font-semibold uppercase text-slate-500">Ya marcaste tu</p>
                <p className={`text-2xl font-extrabold leading-tight ${ACCIONES[ultima[0]].texto}`}>{ACCIONES[ultima[0]].titulo}</p>
                <p className="text-sm text-slate-600 mt-1">a las <strong>{hhmm(asistencia[ultima[2]])}</strong> · no hace falta volver a marcar</p>
                {siguiente && (
                  <p className="text-xs text-slate-500 mt-3">Lo siguiente que marcarás: <strong>{ACCIONES[siguiente].titulo}</strong></p>
                )}
              </div>
              <button onClick={reset} className="w-full h-12 rounded-xl bg-slate-800 hover:bg-slate-900 text-white font-semibold transition-colors">Entendido</button>
            </div>
          ) : A && (
            <div className="space-y-4">
              {/* Lo que se va a marcar, en grande */}
              <div className={`rounded-2xl border ${A.suave} ${A.borde} px-4 py-6 text-center`}>
                <span className={`mx-auto w-14 h-14 rounded-full ${A.fondo} text-white flex items-center justify-center text-xl shadow-sm`}>
                  <i className={`fa-solid ${A.icono}`} />
                </span>
                <p className="mt-3 text-xs font-semibold uppercase text-slate-500">Vas a marcar</p>
                <p className={`text-3xl font-extrabold leading-tight ${A.texto}`}>{A.titulo}</p>
                <p className="mt-1 text-sm text-slate-500">{A.detalle} · <span className="font-semibold text-slate-700">{ahora}</span></p>
              </div>

              {advertencia(accion) && (
                <p className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 text-sm text-amber-900">
                  <i className="fa-solid fa-triangle-exclamation mr-1.5 text-amber-500" />{advertencia(accion)}
                </p>
              )}

              <button onClick={() => handleRegistrar(accion)} disabled={loading}
                className={`w-full h-14 px-4 rounded-xl text-white text-base font-bold transition-colors disabled:opacity-50 ${A.fondo} ${A.hover}`}>
                {loading ? 'Registrando…' : <><i className="fa-solid fa-check mr-2" />{A.boton}</>}
              </button>

              <div className="flex items-center justify-between gap-3 text-sm">
                <button onClick={reset} disabled={loading} className="h-9 text-slate-500 hover:text-slate-800">
                  Cancelar
                </button>
                {siguiente === 'receso_inicio' && !sinRefrigerio && (
                  <button onClick={() => setSinRefrigerio(true)} disabled={loading} className="h-9 text-slate-500 hover:text-slate-800">
                    Hoy no tomo refrigerio →
                  </button>
                )}
                {sinRefrigerio && (
                  <button onClick={() => setSinRefrigerio(false)} disabled={loading} className="h-9 text-slate-500 hover:text-slate-800">
                    ← Volver a refrigerio
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {phase === 'done' && hecho && (
        <div className="w-full bg-white rounded-2xl shadow-sm border border-slate-200 p-5 sm:p-6 space-y-5">
          <div className={`rounded-2xl border ${ACCIONES[hecho.tipo].suave} ${ACCIONES[hecho.tipo].borde} px-4 py-6 text-center`}>
            <span className={`mx-auto w-14 h-14 rounded-full ${ACCIONES[hecho.tipo].fondo} text-white flex items-center justify-center text-xl shadow-sm`}>
              <i className="fa-solid fa-check" />
            </span>
            <p className={`mt-3 text-lg font-bold ${ACCIONES[hecho.tipo].texto}`}>{ACCIONES[hecho.tipo].hecho}</p>
            <p className="text-4xl font-extrabold text-slate-900 leading-tight">{hecho.hora}</p>
            <p className="mt-1 text-sm text-slate-500">{trabajador?.nombre}</p>
          </div>
          <LineaDelDia asistencia={asistencia} siguiente={null} />
          <button onClick={reset}
            className="w-full h-12 bg-slate-800 hover:bg-slate-900 text-white font-semibold rounded-xl transition-colors">
            Siguiente trabajador
          </button>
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
