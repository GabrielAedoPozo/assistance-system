import { useEffect, useRef, useState } from 'react'
import {
  api, hhmm, toDateStr, fmtFecha, fmtHoras, hoyLocal, inicioMes, mondayOf,
  calcTardanzaMin, esTarde, recesoProgramado, recesoMarcado, calcHrsEfectivas, getExcepciones, DESCUENTO_TARDANZA_H,
  setHorarioGlobal, turnoReceso, nombreTurno,
} from './formato.js'
import { exportarTrabajador, exportarPersonal } from './exportarExcel.js'
import HorarioGlobal from './HorarioGlobal.jsx'

const EMPTY_FORM = {
  nombre: '', cargo: '',
  hora_ingreso: '', hora_salida: '',
  excepciones_horario: {},
  trabaja_sabado: false, hora_ingreso_sabado: '', hora_salida_sabado: '',
  trabaja_domingo: false, hora_ingreso_domingo: '', hora_salida_domingo: '',
  receso_hora_inicio: '', receso_hora_fin: '',
  receso_excepcion_sabado: false, receso_hora_inicio_sabado: '', receso_hora_fin_sabado: '',
  receso_excepcion_domingo: false, receso_hora_inicio_domingo: '', receso_hora_fin_domingo: '',
}

const DIAS_LV = { '1': 'Lunes', '2': 'Martes', '3': 'Miércoles', '4': 'Jueves', '5': 'Viernes' }

const inputCls = 'w-full border border-slate-300 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-red-500 bg-white'

const escHtml = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)

function CampoHora({ label, value, onChange }) {
  return (
    <div>
      <label className="block text-xs text-slate-500 mb-1">{label}</label>
      <input type="time" value={value} onChange={onChange} className={inputCls} />
    </div>
  )
}

// Barra superior: logo, volver al punto de marcación y (con sesión) cerrar sesión
function Barra({ onLogout }) {
  return (
    <header className="flex items-center justify-between gap-3 bg-white rounded-2xl border border-slate-200 shadow-sm px-4 sm:px-5 py-3.5">
      <div className="flex items-center gap-3 min-w-0">
        <img src="/img/diway-logo.png" alt="Diway" className="h-7 w-auto shrink-0" />
        <span className="hidden sm:block h-6 w-px bg-slate-200" />
        <span className="hidden sm:block text-sm font-semibold text-slate-500 truncate">Panel de administración</span>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        <a href="/" title="Volver al punto de marcación"
          className="inline-flex items-center gap-2 h-10 px-4 rounded-xl bg-white border border-slate-300 text-slate-700 text-sm font-semibold hover:bg-slate-50 hover:border-slate-400 transition-colors">
          <i className="fa-solid fa-arrow-left text-red-600" /><span className="hidden sm:inline">Volver al registro</span><span className="sm:hidden">Volver</span>
        </a>
        {onLogout && (
          <button onClick={onLogout} title="Cerrar sesión"
            className="inline-flex items-center gap-2 h-10 px-3 sm:px-4 rounded-xl text-sm font-semibold text-slate-500 hover:text-red-600 hover:bg-red-50 transition-colors">
            <i className="fa-solid fa-right-from-bracket" /><span className="hidden sm:inline">Salir</span>
          </button>
        )}
      </div>
    </header>
  )
}

// Título de sección con acento rojo de la marca
function Titulo({ children, extra }) {
  return (
    <h3 className="flex items-center gap-2.5 font-bold text-slate-900 text-lg">
      <span className="w-1.5 h-5 rounded-full bg-red-600" />
      {children}
      {extra != null && <span className="px-2 py-0.5 rounded-full bg-slate-200/70 text-xs font-semibold text-slate-600">{extra}</span>}
    </h3>
  )
}

export default function Administrador({ autenticado }) {
  const [authed, setAuthed] = useState(autenticado)
  const [pwd, setPwd] = useState('')
  const [pwdErr, setPwdErr] = useState(null)
  const [verifying, setVerifying] = useState(false)

  const [trabajadores, setTrabajadores] = useState([])
  const [asistencia, setAsistencia] = useState([])
  const [config, setConfig] = useState(null)
  const [loading, setLoading] = useState(false)
  const [err, setErr] = useState(null)

  const [workerModal, setWorkerModal] = useState(null)
  const [workerForm, setWorkerForm] = useState(EMPTY_FORM)
  const [workerSaving, setWorkerSaving] = useState(false)
  const [workerErr, setWorkerErr] = useState(null)

  const [asistModal, setAsistModal] = useState(null)
  const [asistForm, setAsistForm] = useState({ hora_entrada: '', receso_inicio: '', receso_fin: '', hora_salida: '' })
  const [asistSaving, setAsistSaving] = useState(false)
  const [asistErr, setAsistErr] = useState(null)

  const [eliminados, setEliminados] = useState([])
  const [verEliminados, setVerEliminados] = useState(false)
  const [eliminar, setEliminar] = useState(null)
  const [eliminarModo, setEliminarModo] = useState('conservar')
  const [eliminarOk, setEliminarOk] = useState(false)
  const [eliminando, setEliminando] = useState(false)
  const [eliminarErr, setEliminarErr] = useState(null)

  const [qrWorker, setQrWorker] = useState(null)
  const [qrDataUrl, setQrDataUrl] = useState(null)
  const [asistFilter, setAsistFilter] = useState('')
  const [selectedDays, setSelectedDays] = useState({})
  const [histAbierto, setHistAbierto] = useState({})

  const [exportDesde, setExportDesde] = useState(inicioMes)
  const [exportHasta, setExportHasta] = useState(hoyLocal)
  const [exportando, setExportando] = useState(false)
  const [exportandoId, setExportandoId] = useState(null)

  // Se carga desde el inicio del mes (para el historial) o desde la fecha de exportación si es anterior
  const desdeCarga = exportDesde && exportDesde < inicioMes() ? exportDesde : inicioMes()

  // Llamada protegida: si la sesión venció, vuelve a pedir la contraseña
  const llamar = async (path, opts) => {
    try {
      return await api(path, opts)
    } catch (e) {
      if (e.status === 401) setAuthed(false)
      throw e
    }
  }

  const load = async () => {
    setLoading(true); setErr(null)
    try {
      const [tw, as, cfg, el] = await Promise.all([
        llamar('/api/trabajadores'),
        llamar(`/api/asistencia?desde=${desdeCarga}&hasta=${hoyLocal()}`),
        llamar('/api/configuracion'),
        llamar('/api/trabajadores?eliminados'),
      ])
      // Antes de guardar en el estado: los cálculos de horas y el Excel usan el receso global
      setHorarioGlobal(cfg)
      setTrabajadores(tw); setAsistencia(as); setConfig(cfg); setEliminados(el)
    } catch (e) { setErr(e.message) }
    finally { setLoading(false) }
  }

  useEffect(() => { if (authed) load() }, [authed, desdeCarga])

  // Al volver a la pestaña del navegador (el panel suele quedar abierto horas o días): datos al día
  // y, si nadie lo cambió a mano, el "Hasta" del reporte pasa a hoy
  const hastaManual = useRef(false)
  useEffect(() => {
    const alVolver = () => {
      if (document.visibilityState !== 'visible' || !authed) return
      if (!hastaManual.current) setExportHasta(hoyLocal())
      load()
    }
    document.addEventListener('visibilitychange', alVolver)
    return () => document.removeEventListener('visibilitychange', alVolver)
  })

  const handleLogin = async () => {
    setVerifying(true); setPwdErr(null)
    try {
      await api('/api/login', { method: 'POST', body: JSON.stringify({ clave: pwd }) })
      setPwd(''); setAuthed(true)
    } catch (e) { setPwdErr(e.message) }
    finally { setVerifying(false) }
  }

  const handleLogout = async () => {
    await api('/api/logout', { method: 'POST' }).catch(() => {})
    setAuthed(false)
  }

  const setCampo = (k) => (e) => setWorkerForm((f) => ({ ...f, [k]: e.target.value }))
  const setCheck = (k) => (e) => setWorkerForm((f) => ({ ...f, [k]: e.target.checked }))

  const openCreate = () => {
    setWorkerForm(EMPTY_FORM)
    setWorkerErr(null); setWorkerModal({ mode: 'create' })
  }

  const openEdit = (w) => {
    const h = (t) => t?.slice(0, 5) || ''
    setWorkerForm({
      nombre: w.nombre, cargo: w.cargo || '',
      hora_ingreso: h(w.hora_ingreso), hora_salida: h(w.hora_salida),
      excepciones_horario: getExcepciones(w),
      trabaja_sabado: !!w.trabaja_sabado,
      hora_ingreso_sabado: h(w.hora_ingreso_sabado), hora_salida_sabado: h(w.hora_salida_sabado),
      trabaja_domingo: !!w.trabaja_domingo,
      hora_ingreso_domingo: h(w.hora_ingreso_domingo), hora_salida_domingo: h(w.hora_salida_domingo),
      receso_hora_inicio: h(w.receso_hora_inicio), receso_hora_fin: h(w.receso_hora_fin),
      receso_excepcion_sabado: !!w.receso_hora_inicio_sabado,
      receso_hora_inicio_sabado: h(w.receso_hora_inicio_sabado), receso_hora_fin_sabado: h(w.receso_hora_fin_sabado),
      receso_excepcion_domingo: !!w.receso_hora_inicio_domingo,
      receso_hora_inicio_domingo: h(w.receso_hora_inicio_domingo), receso_hora_fin_domingo: h(w.receso_hora_fin_domingo),
    })
    setWorkerErr(null); setWorkerModal({ mode: 'edit', worker: w })
  }

  const saveWorker = async () => {
    const f = workerForm
    if (!f.nombre.trim()) { setWorkerErr('El nombre es requerido'); return }
    setWorkerSaving(true); setWorkerErr(null)
    const recesoSab = f.trabaja_sabado && f.receso_excepcion_sabado
    const recesoDom = f.trabaja_domingo && f.receso_excepcion_domingo
    const payload = {
      nombre: f.nombre.trim(),
      cargo: f.cargo.trim(),
      hora_ingreso: f.hora_ingreso || null,
      hora_salida: f.hora_salida || null,
      excepciones_horario: Object.keys(f.excepciones_horario).length ? f.excepciones_horario : null,
      trabaja_sabado: f.trabaja_sabado,
      hora_ingreso_sabado: f.trabaja_sabado ? (f.hora_ingreso_sabado || null) : null,
      hora_salida_sabado: f.trabaja_sabado ? (f.hora_salida_sabado || null) : null,
      trabaja_domingo: f.trabaja_domingo,
      hora_ingreso_domingo: f.trabaja_domingo ? (f.hora_ingreso_domingo || null) : null,
      hora_salida_domingo: f.trabaja_domingo ? (f.hora_salida_domingo || null) : null,
      receso_hora_inicio: f.receso_hora_inicio || null,
      receso_hora_fin: f.receso_hora_fin || null,
      receso_hora_inicio_sabado: recesoSab ? (f.receso_hora_inicio_sabado || null) : null,
      receso_hora_fin_sabado: recesoSab ? (f.receso_hora_fin_sabado || null) : null,
      receso_hora_inicio_domingo: recesoDom ? (f.receso_hora_inicio_domingo || null) : null,
      receso_hora_fin_domingo: recesoDom ? (f.receso_hora_fin_domingo || null) : null,
    }
    try {
      if (workerModal.mode === 'create') {
        await llamar('/api/trabajadores', { method: 'POST', body: JSON.stringify(payload) })
      } else {
        await llamar(`/api/trabajadores/${workerModal.worker.id}`, { method: 'PUT', body: JSON.stringify(payload) })
      }
      setWorkerModal(null); load()
    } catch (e) { setWorkerErr(e.message) }
    finally { setWorkerSaving(false) }
  }

  // Eliminar trabajador: conservando su historial (se oculta, el QR deja de servir) o borrándolo todo
  const abrirEliminar = (w) => { setEliminar(w); setEliminarModo('conservar'); setEliminarOk(false); setEliminarErr(null) }

  const confirmarEliminar = async () => {
    setEliminando(true); setEliminarErr(null)
    try {
      await llamar(`/api/trabajadores/${eliminar.id}?historial=${eliminarModo}`, { method: 'DELETE' })
      setEliminar(null); load()
    } catch (e) { setEliminarErr(e.message) }
    finally { setEliminando(false) }
  }

  // Borra para siempre el historial de un trabajador ya eliminado
  const eliminarHistorial = async (w) => {
    if (!confirm(`¿Eliminar el historial de ${w.nombre}? Se borrarán sus ${w.registros} registros de asistencia y no se puede deshacer.`)) return
    try { await llamar(`/api/trabajadores/${w.id}?historial=borrar`, { method: 'DELETE' }); load() }
    catch (e) { setErr(e.message) }
  }

  const toggleActivo = async (w) => {
    if (w.activo && !confirm(`¿Desactivar a ${w.nombre}? No podrá marcar asistencia hasta que lo vuelvas a activar.`)) return
    try {
      await llamar(`/api/trabajadores/${w.id}`, { method: 'PATCH', body: JSON.stringify({ activo: !w.activo }) })
      load()
    } catch (e) { setErr(e.message) }
  }

  const setAsistCampo = (k) => (e) => setAsistForm((f) => ({ ...f, [k]: e.target.value }))

  const openAsistEdit = (rec) => {
    const h = (t) => t?.slice(0, 5) || ''
    setAsistForm({
      hora_entrada: h(rec.hora_entrada), receso_inicio: h(rec.receso_inicio),
      receso_fin: h(rec.receso_fin), hora_salida: h(rec.hora_salida),
    })
    setAsistErr(null); setAsistModal({ record: rec })
  }

  const saveAsist = async () => {
    setAsistSaving(true); setAsistErr(null)
    try {
      await llamar(`/api/asistencia/${asistModal.record.id}`, { method: 'PUT', body: JSON.stringify(asistForm) })
      setAsistModal(null); load()
    } catch (e) { setAsistErr(e.message) }
    finally { setAsistSaving(false) }
  }

  const deleteAsist = async (id) => {
    if (!confirm('¿Eliminar este registro de asistencia?')) return
    try { await llamar(`/api/asistencia/${id}`, { method: 'DELETE' }); load() }
    catch (e) { setErr(e.message) }
  }

  const showQr = async (w) => {
    setQrWorker(w); setQrDataUrl(null)
    try {
      const { default: QRCode } = await import('qrcode')
      setQrDataUrl(await QRCode.toDataURL(w.qr_token, { width: 300, margin: 2 }))
    } catch { setQrDataUrl('error') }
  }

  const printQr = () => {
    if (!qrDataUrl || qrDataUrl === 'error') return
    const win = window.open('', '_blank', 'width=400,height=500')
    win.document.write(`<!DOCTYPE html><html><head><title>QR - ${escHtml(qrWorker.nombre)}</title>
      <style>body{margin:0;display:flex;flex-direction:column;align-items:center;justify-content:center;height:100vh;font-family:sans-serif;}
      h2{font-size:1.2rem;margin-bottom:.5rem;} p{margin:0;color:#666;font-size:.9rem;}</style></head>
      <body><h2>${escHtml(qrWorker.nombre)}</h2><p>${escHtml(qrWorker.cargo)}</p>
      <img src="${qrDataUrl}" style="width:260px;margin-top:12px;" /><script>window.onload=()=>window.print();</script></body></html>`)
    win.document.close()
  }

  // El Excel se arma con datos recién pedidos al servidor, no con los que se cargaron al abrir el panel
  // (si el panel quedó abierto desde temprano, faltarían las marcaciones hechas después)
  const datosFrescos = async () => {
    const [tw, as] = await Promise.all([
      llamar('/api/trabajadores'),
      llamar(`/api/asistencia?desde=${exportDesde}&hasta=${exportHasta}`),
    ])
    setTrabajadores(tw)
    return { tw, as }
  }

  const handleExportarTrabajador = async (w) => {
    if (exportandoId !== null) return
    setExportandoId(w.id)
    try {
      const { tw, as } = await datosFrescos()
      await exportarTrabajador({ trabajador: tw.find((t) => t.id === w.id) || w, asistencia: as, desde: exportDesde, hasta: exportHasta })
    }
    catch (e) { setErr('No se pudo generar el Excel: ' + e.message) }
    finally { setExportandoId(null) }
  }

  const handleExportarPersonal = async () => {
    if (exportando) return
    setExportando(true)
    try {
      const { tw, as } = await datosFrescos()
      await exportarPersonal({ trabajadores: tw, asistencia: as, desde: exportDesde, hasta: exportHasta })
    }
    catch (e) { setErr('No se pudo generar el Excel: ' + e.message) }
    finally { setExportando(false) }
  }

  if (!authed) {
    return (
      <div className="space-y-6">
        <Barra />
        <div className="w-full max-w-sm mx-auto mt-10 bg-white rounded-2xl shadow-sm border border-slate-200 p-7 space-y-5">
          <div className="text-center">
            <div className="w-12 h-12 rounded-full bg-red-50 flex items-center justify-center mx-auto mb-3">
              <i className="fa-solid fa-lock text-red-600 text-lg" />
            </div>
            <h3 className="font-bold text-slate-900 text-lg">Acceso administrador</h3>
            <p className="text-xs text-slate-500 mt-1">Ingresa la contraseña para continuar</p>
          </div>
          <input type="password" value={pwd} onChange={(e) => setPwd(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleLogin()}
            placeholder="Contraseña" autoFocus
            className="w-full border border-slate-300 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-red-500" />
          {pwdErr && <p className="text-xs text-red-500 text-center">{pwdErr}</p>}
          <button onClick={handleLogin} disabled={verifying}
            className="w-full h-11 bg-red-600 hover:bg-red-700 text-white font-semibold rounded-xl transition-colors">
            {verifying ? 'Verificando…' : 'Ingresar'}
          </button>
        </div>
      </div>
    )
  }

  const enPeriodo = asistencia.filter((a) => { const f = toDateStr(a.fecha); return f >= exportDesde && f <= exportHasta }).length

  return (
    <div className="space-y-10">
      <Barra onLogout={handleLogout} />

      {err && <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-red-700 text-sm">{err}</div>}

      {/* ── Exportar reportes ─── */}
      <div className="bg-white border border-slate-200 shadow-sm rounded-2xl p-5 sm:p-6">
        <div className="flex items-center gap-3 mb-5">
          <div className="w-10 h-10 rounded-xl bg-emerald-50 flex items-center justify-center shrink-0">
            <i className="fa-solid fa-file-excel text-emerald-600" />
          </div>
          <div>
            <h3 className="font-bold text-slate-900">Exportar reportes</h3>
            <p className="text-xs text-slate-500">Selecciona el período y descarga el reporte</p>
          </div>
        </div>
        <div className="flex flex-wrap items-end gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Desde</label>
            <input type="date" value={exportDesde} max={exportHasta} onChange={(e) => setExportDesde(e.target.value)}
              className="border border-slate-300 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-500 bg-white" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Hasta</label>
            <input type="date" value={exportHasta} min={exportDesde} max={hoyLocal()}
              onChange={(e) => { hastaManual.current = true; setExportHasta(e.target.value) }}
              className="border border-slate-300 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-500 bg-white" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Todo el personal</label>
            <button onClick={handleExportarPersonal} disabled={exportando || loading}
              className="flex items-center gap-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-sm font-semibold px-4 py-2 rounded-xl transition-colors">
              <i className="fa-solid fa-download" />
              {exportando ? 'Generando…' : 'Descargar Excel'}
            </button>
          </div>
          <p className="text-xs text-slate-400 self-end pb-2">{enPeriodo} registros en el período</p>
        </div>
        <p className="text-xs text-slate-400 mt-4">
          <i className="fa-solid fa-circle-info mr-1.5 text-emerald-500" />
          Para exportar un solo trabajador, usa el ícono <i className="fa-solid fa-file-excel mx-0.5 text-emerald-600" /> en su tarjeta abajo
        </p>
      </div>

      {/* ── Trabajadores ─── */}
      <div>
        <div className="flex items-center justify-between gap-3 mb-5">
          <div>
            <Titulo extra={trabajadores.length}>Trabajadores</Titulo>
            <p className="text-xs text-slate-500 mt-1 ml-4">Personal registrado en el sistema</p>
          </div>
          <button onClick={openCreate}
            className="flex items-center gap-2 bg-red-600 hover:bg-red-700 text-white text-sm font-semibold px-4 py-2.5 rounded-xl transition-colors shadow-sm">
            <i className="fa-solid fa-plus" /> Nuevo trabajador
          </button>
        </div>
        {loading && !trabajadores.length ? <p className="text-sm text-slate-400">Cargando…</p> : (
          <div className="space-y-3">
            {trabajadores.length === 0 && (
              <div className="text-center py-12 text-slate-400 bg-white rounded-2xl border border-slate-200">
                <div className="text-3xl text-slate-300 mb-4"><i className="fa-solid fa-users" /></div>
                <p className="text-sm">Sin trabajadores registrados</p>
              </div>
            )}
            {trabajadores.map((w) => (
              <div key={w.id} className="bg-white rounded-2xl border border-slate-200 shadow-sm px-4 sm:px-5 py-4 flex items-center gap-4 hover:border-slate-300 transition-colors">
                <div className="w-10 h-10 rounded-full bg-red-50 flex items-center justify-center text-red-600 font-bold text-sm shrink-0">
                  {w.nombre.charAt(0).toUpperCase()}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-semibold text-slate-800 text-sm truncate">{w.nombre}</p>
                  <p className="text-xs text-slate-500 truncate">
                    {w.cargo || 'Sin cargo'}
                    {w.hora_ingreso ? ` · ${hhmm(w.hora_ingreso)}–${hhmm(w.hora_salida)}` : ''}
                  </p>
                </div>
                <span className={`px-2.5 py-1 rounded-full text-xs font-semibold shrink-0 ${w.activo ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}>
                  {w.activo ? 'Activo' : 'Inactivo'}
                </span>
                <div className="flex items-center gap-1 shrink-0">
                  <button onClick={() => handleExportarTrabajador(w)} title="Exportar Excel individual"
                    disabled={exportandoId === w.id}
                    className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-emerald-600 hover:bg-emerald-50 disabled:opacity-40 transition-colors">
                    {exportandoId === w.id
                      ? <i className="fa-solid fa-spinner fa-spin text-xs" />
                      : <i className="fa-solid fa-file-excel text-xs" />}
                  </button>
                  <button onClick={() => showQr(w)} title="Ver QR"
                    className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors">
                    <i className="fa-solid fa-qrcode text-xs" />
                  </button>
                  <button onClick={() => openEdit(w)} title="Editar"
                    className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-amber-600 hover:bg-amber-50 transition-colors">
                    <i className="fa-solid fa-pen text-xs" />
                  </button>
                  <button onClick={() => toggleActivo(w)} title={w.activo ? 'Desactivar' : 'Activar'}
                    className="w-8 h-8 rounded-lg flex items-center justify-center transition-colors">
                    <i className={`fa-solid text-xl ${w.activo ? 'fa-toggle-on text-emerald-500 hover:text-red-400' : 'fa-toggle-off text-slate-300 hover:text-emerald-500'}`} />
                  </button>
                  <button onClick={() => abrirEliminar(w)} title="Eliminar trabajador"
                    className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-300 hover:text-red-600 hover:bg-red-50 transition-colors">
                    <i className="fa-solid fa-trash text-xs" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Eliminados que conservan su historial */}
        {eliminados.length > 0 && (
          <div className="mt-4">
            <button onClick={() => setVerEliminados((v) => !v)} className="text-sm text-slate-500 hover:text-slate-800">
              <i className={`fa-solid fa-chevron-down text-xs mr-1.5 transition-transform ${verEliminados ? 'rotate-180' : ''}`} />
              Trabajadores eliminados con historial conservado ({eliminados.length})
            </button>
            {verEliminados && (
              <div className="mt-3 bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100">
                {eliminados.map((w) => (
                  <div key={w.id} className="px-4 sm:px-5 py-3 flex flex-wrap items-center gap-3">
                    <div className="flex-1 min-w-40">
                      <p className="text-sm font-semibold text-slate-700">{w.nombre}</p>
                      <p className="text-xs text-slate-400">
                        {w.cargo || 'Sin cargo'} · {w.registros} registro{w.registros !== 1 ? 's' : ''}
                        {w.registros > 0 && ` (${fmtFecha(w.desde)} – ${fmtFecha(w.hasta)})`}
                      </p>
                    </div>
                    <button onClick={() => eliminarHistorial(w)}
                      className="h-9 px-3 rounded-lg text-xs font-semibold text-red-600 bg-red-50 hover:bg-red-100 transition-colors">
                      <i className="fa-solid fa-trash mr-1.5" />Eliminar historial
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* ── Historial de asistencia ─── */}
      <div>
        <div className="flex items-center justify-between mb-5 flex-wrap gap-3">
          <div>
            <Titulo>Historial de asistencia</Titulo>
            <p className="text-xs text-slate-500 mt-1 ml-4">Mes actual · toca un trabajador para ver sus días</p>
            <div className="flex flex-wrap gap-x-4 gap-y-1 mt-2 ml-4 text-xs text-slate-500">
              <span className="inline-flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-emerald-400" />Puntual</span>
              <span className="inline-flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-amber-400" />Tarde</span>
              <span className="inline-flex items-center gap-1.5"><span className="w-2 h-2 rounded-full border border-amber-400" />Sin salida</span>
            </div>
          </div>
          <input type="text" value={asistFilter} onChange={(e) => setAsistFilter(e.target.value)}
            placeholder="Buscar trabajador…"
            className="border border-slate-300 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-500 w-48" />
        </div>
        {loading && !asistencia.length ? <p className="text-sm text-slate-400">Cargando…</p> : (() => {
          const mesActual = inicioMes().slice(0, 7)
          const grupos = new Map()
          asistencia.forEach((a) => {
            if (!toDateStr(a.fecha).startsWith(mesActual)) return
            if (!grupos.has(a.trabajador_id)) grupos.set(a.trabajador_id, { nombre: a.trabajador_nombre, recs: [] })
            grupos.get(a.trabajador_id).recs.push(a)
          })
          const lista = [...grupos.entries()]
            .filter(([, g]) => !asistFilter || g.nombre.toLowerCase().includes(asistFilter.toLowerCase()))
            .sort(([, a], [, b]) => a.nombre.localeCompare(b.nombre))
          if (lista.length === 0)
            return <p className="text-sm text-slate-400 py-10 text-center bg-white rounded-2xl border border-slate-200">Sin registros este mes</p>

          return (
            <div className="space-y-4">
              {lista.map(([id, { nombre, recs }]) => {
                recs.sort((a, b) => toDateStr(b.fecha).localeCompare(toDateStr(a.fecha)))
                const selFecha = selectedDays[id] ?? toDateStr(recs[0]?.fecha)
                const sel = recs.find((r) => toDateStr(r.fecha) === selFecha)

                const semanas = {}
                recs.forEach((r) => { (semanas[mondayOf(toDateStr(r.fecha))] ??= []).push(r) })
                const semanaKeys = Object.keys(semanas).sort().reverse()
                const totalHrs = recs.reduce((sum, r) => sum + calcHrsEfectivas(r), 0)

                return (
                  <div key={id} className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
                    {/* Cabecera del trabajador: pestaña que abre/cierra el detalle */}
                    <button onClick={() => setHistAbierto((s) => ({ ...s, [id]: !s[id] }))}
                      className={`w-full px-5 py-3.5 flex items-center gap-3 text-left transition-colors hover:bg-slate-50 ${histAbierto[id] ? 'bg-slate-50 border-b border-slate-200' : ''}`}>
                      <div className="w-8 h-8 rounded-full bg-red-50 flex items-center justify-center text-red-600 font-bold text-xs shrink-0">
                        {nombre.charAt(0).toUpperCase()}
                      </div>
                      <span className="font-semibold text-slate-800 text-sm flex-1">{nombre}</span>
                      <div className="text-right shrink-0">
                        <p className="text-xs font-bold text-slate-700">{fmtHoras(Math.round(totalHrs * 10) / 10)}</p>
                        <p className="text-xs text-slate-400">{recs.length} día{recs.length !== 1 ? 's' : ''}</p>
                      </div>
                      <i className={`fa-solid fa-chevron-down text-xs text-slate-400 shrink-0 transition-transform ${histAbierto[id] ? 'rotate-180' : ''}`} />
                    </button>

                    {histAbierto[id] && (<>
                    {/* Chips agrupados por semana */}
                    <div className="px-5 pt-4 pb-3 space-y-3.5">
                      {semanaKeys.map((wk, wi) => (
                        <div key={wk}>
                          <p className="text-xs font-semibold text-slate-400 uppercase mb-2">
                            Semana {semanaKeys.length - wi}
                          </p>
                          <div className="flex flex-wrap gap-1.5">
                            {semanas[wk].map((r) => {
                              const iso = toDateStr(r.fecha)
                              const chip = new Date(iso + 'T00:00:00').toLocaleDateString('es-PE', { weekday: 'short', day: '2-digit', month: '2-digit' })
                              const active = selFecha === iso
                              return (
                                <button key={iso}
                                  onClick={() => setSelectedDays((prev) => ({ ...prev, [id]: iso }))}
                                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors ${
                                    active
                                      ? 'bg-red-600 text-white shadow-sm'
                                      : !r.hora_salida
                                        ? 'bg-slate-100 text-slate-500 border border-amber-300 hover:bg-amber-50'
                                        : esTarde(r)
                                          ? 'bg-amber-100 text-amber-700 hover:bg-amber-200'
                                          : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                                  }`}
                                >{chip}</button>
                              )
                            })}
                          </div>
                        </div>
                      ))}
                    </div>

                    {/* Detalle del día seleccionado */}
                    {sel && (
                      <div className="px-5 pb-5">
                        <div className="bg-slate-50 rounded-xl p-4 border border-slate-100">
                          <div className="flex items-center justify-between mb-3">
                            <p className="text-sm font-semibold text-slate-700 capitalize">{fmtFecha(sel.fecha)}</p>
                            <div className="flex gap-1">
                              <button onClick={() => openAsistEdit(sel)} title="Editar"
                                className="p-1.5 rounded-lg text-slate-400 hover:text-amber-600 hover:bg-amber-50 transition-colors">
                                <i className="fa-solid fa-pen text-xs" />
                              </button>
                              <button onClick={() => deleteAsist(sel.id)} title="Eliminar"
                                className="p-1.5 rounded-lg text-slate-400 hover:text-red-500 hover:bg-red-50 transition-colors">
                                <i className="fa-solid fa-trash text-xs" />
                              </button>
                            </div>
                          </div>
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                            <div className="bg-white rounded-xl p-3 border border-slate-100">
                              <p className="text-xs text-slate-400 mb-1">Entrada</p>
                              <p className="font-bold text-emerald-700 text-base leading-tight">{hhmm(sel.hora_entrada)}</p>
                              {sel.hora_entrada && (esTarde(sel)
                                ? <span className="text-xs text-amber-600 font-medium">Tarde ({calcTardanzaMin(sel)} min)</span>
                                : <span className="text-xs text-emerald-600 font-medium">Puntual</span>)}
                            </div>
                            <div className="bg-white rounded-xl p-3 border border-slate-100">
                              <p className="text-xs text-slate-400 mb-1">Receso</p>
                              <p className="font-bold text-amber-600 text-base leading-tight">{recesoMarcado(sel)}</p>
                              {turnoReceso(sel) && <span className="block text-xs text-slate-500">Turno {nombreTurno(turnoReceso(sel))}</span>}
                              {sel.receso_inicio && !sel.receso_fin && <span className="text-xs text-amber-600 font-medium">Sin fin</span>}
                              {!sel.receso_inicio && <span className="text-xs text-slate-400">No marcado</span>}
                            </div>
                            <div className="bg-white rounded-xl p-3 border border-slate-100">
                              <p className="text-xs text-slate-400 mb-1">Salida</p>
                              <p className="font-bold text-red-600 text-base leading-tight">{hhmm(sel.hora_salida)}</p>
                              {!sel.hora_salida && <span className="text-xs text-amber-600 font-medium">Sin registro</span>}
                            </div>
                            <div className="bg-white rounded-xl p-3 border border-slate-100">
                              <p className="text-xs text-slate-400 mb-1">Horas</p>
                              <p className="font-bold text-slate-800 text-base leading-tight">
                                {fmtHoras(Math.round(calcHrsEfectivas(sel) * 10) / 10)}
                              </p>
                              {(() => {
                                const tarde = esTarde(sel)
                                const receso = recesoProgramado(sel)
                                if (tarde && receso) return <span className="text-xs text-amber-600">−{DESCUENTO_TARDANZA_H}h tard. + receso</span>
                                if (tarde) return <span className="text-xs text-amber-600">−{DESCUENTO_TARDANZA_H}h descuento</span>
                                if (receso) return <span className="text-xs text-slate-400">Receso desc.</span>
                                return null
                              })()}
                            </div>
                          </div>
                        </div>
                      </div>
                    )}
                    </>)}
                  </div>
                )
              })}
            </div>
          )
        })()}
      </div>

      {/* ── Horarios globales (al final: se usa poco) ─── */}
      {config && <HorarioGlobal trabajadores={trabajadores} config={config} llamar={llamar} onGuardado={load} />}

      {/* Modal: crear/editar trabajador */}
      {workerModal && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4" onClick={() => setWorkerModal(null)}>
          <div className="w-full max-w-sm bg-white rounded-2xl shadow-2xl p-6 space-y-5 max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <h3 className="font-bold text-slate-800 text-lg">
              {workerModal.mode === 'create' ? 'Nuevo Trabajador' : 'Editar Trabajador'}
            </h3>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Nombre *</label>
                <input value={workerForm.nombre} onChange={setCampo('nombre')} placeholder="Nombre completo" autoFocus className={inputCls} />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Cargo</label>
                <input value={workerForm.cargo} onChange={setCampo('cargo')} placeholder="Ej: Operario, Vigilante…" className={inputCls} />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1.5">Horario Lun–Vie</label>
                <div className="grid grid-cols-2 gap-3">
                  <CampoHora label="Hora ingreso" value={workerForm.hora_ingreso} onChange={setCampo('hora_ingreso')} />
                  <CampoHora label="Hora salida" value={workerForm.hora_salida} onChange={setCampo('hora_salida')} />
                </div>
              </div>

              <div className="border border-slate-200 rounded-xl p-3 space-y-2">
                <label className="block text-xs font-semibold text-slate-600 mb-1.5">Excepciones por día</label>
                <div className="flex gap-1.5">
                  {[['1', 'L'], ['2', 'M'], ['3', 'X'], ['4', 'J'], ['5', 'V']].map(([d, lbl]) => {
                    const active = !!workerForm.excepciones_horario[d]
                    return (
                      <button type="button" key={d}
                        onClick={() => setWorkerForm((f) => {
                          const ex = { ...f.excepciones_horario }
                          if (active) delete ex[d]
                          else ex[d] = { hora_ingreso: f.hora_ingreso, hora_salida: f.hora_salida }
                          return { ...f, excepciones_horario: ex }
                        })}
                        className={`w-9 h-9 rounded-lg text-xs font-bold transition-colors ${active ? 'bg-red-600 text-white shadow' : 'bg-slate-100 text-slate-500 hover:bg-slate-200'}`}
                      >{lbl}</button>
                    )
                  })}
                </div>
                {Object.entries(workerForm.excepciones_horario).sort().map(([d, val]) => {
                  const setEx = (k) => (e) => setWorkerForm((f) => ({
                    ...f, excepciones_horario: { ...f.excepciones_horario, [d]: { ...f.excepciones_horario[d], [k]: e.target.value } },
                  }))
                  return (
                    <div key={d} className="grid grid-cols-2 gap-3 pt-1">
                      <CampoHora label={`${DIAS_LV[d]} — Ingreso`} value={val.hora_ingreso || ''} onChange={setEx('hora_ingreso')} />
                      <CampoHora label={`${DIAS_LV[d]} — Salida`} value={val.hora_salida || ''} onChange={setEx('hora_salida')} />
                    </div>
                  )
                })}
              </div>

              {[['sabado', 'sábado'], ['domingo', 'domingo']].map(([k, nombreDia]) => (
                <div key={k} className="border border-slate-200 rounded-xl p-3 space-y-2">
                  <label className="flex items-center gap-2 cursor-pointer select-none">
                    <input type="checkbox" checked={workerForm[`trabaja_${k}`]} onChange={setCheck(`trabaja_${k}`)}
                      className="w-4 h-4 accent-red-600" />
                    <span className="text-xs font-semibold text-slate-600">¿Trabaja el {nombreDia}?</span>
                  </label>
                  {workerForm[`trabaja_${k}`] && (
                    <div className="grid grid-cols-2 gap-3 pt-1">
                      <CampoHora label="Hora ingreso" value={workerForm[`hora_ingreso_${k}`]} onChange={setCampo(`hora_ingreso_${k}`)} />
                      <CampoHora label="Hora salida" value={workerForm[`hora_salida_${k}`]} onChange={setCampo(`hora_salida_${k}`)} />
                    </div>
                  )}
                </div>
              ))}

              <div className="border border-amber-200 bg-amber-50 rounded-xl p-3 space-y-2">
                <p className="text-xs font-semibold text-amber-800">
                  <i className="fa-solid fa-mug-hot mr-1.5" />
                  Receso / Almuerzo
                </p>
                <div className="grid grid-cols-2 gap-3">
                  <CampoHora label="Inicio" value={workerForm.receso_hora_inicio} onChange={setCampo('receso_hora_inicio')} />
                  <CampoHora label="Fin" value={workerForm.receso_hora_fin} onChange={setCampo('receso_hora_fin')} />
                </div>
                {[['sabado', 'sábado', 'Sáb.'], ['domingo', 'domingo', 'Dom.']].map(([k, nombreDia, corto]) => workerForm[`trabaja_${k}`] && (
                  <div key={k} className="space-y-1.5 pt-1">
                    <label className="flex items-center gap-2 cursor-pointer select-none">
                      <input type="checkbox" checked={workerForm[`receso_excepcion_${k}`]} onChange={setCheck(`receso_excepcion_${k}`)}
                        className="w-3.5 h-3.5 accent-amber-500" />
                      <span className="text-xs text-amber-700">Receso diferente el {nombreDia}</span>
                    </label>
                    {workerForm[`receso_excepcion_${k}`] && (
                      <div className="grid grid-cols-2 gap-3 pt-0.5">
                        <CampoHora label={`${corto} Inicio`} value={workerForm[`receso_hora_inicio_${k}`]} onChange={setCampo(`receso_hora_inicio_${k}`)} />
                        <CampoHora label={`${corto} Fin`} value={workerForm[`receso_hora_fin_${k}`]} onChange={setCampo(`receso_hora_fin_${k}`)} />
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
            {workerErr && <p className="text-xs text-red-500">{workerErr}</p>}
            <div className="flex gap-3 pt-1">
              <button onClick={() => setWorkerModal(null)} className="flex-1 h-10 border border-slate-300 rounded-xl text-sm text-slate-600 hover:bg-slate-50">Cancelar</button>
              <button onClick={saveWorker} disabled={workerSaving}
                className="flex-1 h-10 bg-red-600 hover:bg-red-700 text-white font-semibold rounded-xl text-sm transition-colors">
                {workerSaving ? 'Guardando…' : 'Guardar'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: eliminar trabajador */}
      {eliminar && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4" onClick={() => setEliminar(null)}>
          <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl p-6 space-y-4" onClick={(e) => e.stopPropagation()}>
            <div>
              <h3 className="font-bold text-slate-900 text-lg">Eliminar a {eliminar.nombre}</h3>
              <p className="text-sm text-slate-500">Su perfil se borra y su código QR deja de funcionar. ¿Qué hacemos con su historial?</p>
            </div>
            {[
              ['conservar', 'Conservar su historial', 'Sus marcaciones siguen apareciendo en el historial y en los reportes de Excel.', 'Recomendado'],
              ['borrar', 'Borrar todo', 'Se borran su perfil y todas sus marcaciones. No se puede deshacer.', null],
            ].map(([k, titulo, texto, etiqueta]) => (
              <label key={k} className={`flex gap-3 rounded-xl border-2 p-3 cursor-pointer transition-colors ${eliminarModo === k ? (k === 'borrar' ? 'border-red-500 bg-red-50' : 'border-slate-800 bg-slate-50') : 'border-slate-200 hover:border-slate-300'}`}>
                <input type="radio" name="modo-eliminar" checked={eliminarModo === k} onChange={() => { setEliminarModo(k); setEliminarOk(false) }} className="mt-1 w-4 h-4 accent-red-600" />
                <span>
                  <span className="block text-sm font-semibold text-slate-900">
                    {titulo}{etiqueta && <span className="ml-2 px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-700 text-[10px] font-bold">{etiqueta}</span>}
                  </span>
                  <span className="block text-xs text-slate-500 mt-0.5">{texto}</span>
                </span>
              </label>
            ))}
            {eliminarModo === 'borrar' && (
              <label className="flex items-center gap-2 text-sm text-red-700 cursor-pointer select-none">
                <input type="checkbox" checked={eliminarOk} onChange={(e) => setEliminarOk(e.target.checked)} className="w-4 h-4 accent-red-600" />
                Entiendo que se borrarán todas sus marcaciones y no se puede deshacer
              </label>
            )}
            {eliminarErr && <p className="text-xs text-red-500">{eliminarErr}</p>}
            <div className="flex gap-3">
              <button onClick={() => setEliminar(null)} className="flex-1 h-10 border border-slate-300 rounded-xl text-sm text-slate-600 hover:bg-slate-50">Cancelar</button>
              <button onClick={confirmarEliminar} disabled={eliminando || (eliminarModo === 'borrar' && !eliminarOk)}
                className="flex-1 h-10 bg-red-600 hover:bg-red-700 text-white font-semibold rounded-xl text-sm transition-colors disabled:opacity-40">
                {eliminando ? 'Eliminando…' : 'Eliminar'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: editar asistencia */}
      {asistModal && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4" onClick={() => setAsistModal(null)}>
          <div className="w-full max-w-xs bg-white rounded-2xl shadow-2xl p-6 space-y-4" onClick={(e) => e.stopPropagation()}>
            <h3 className="font-bold text-slate-800">Editar Asistencia</h3>
            <p className="text-sm text-slate-500">{asistModal.record.trabajador_nombre} — {fmtFecha(asistModal.record.fecha)}</p>
            <div className="space-y-3">
              <CampoHora label="Hora entrada" value={asistForm.hora_entrada} onChange={setAsistCampo('hora_entrada')} />
              <div className="grid grid-cols-2 gap-3">
                <CampoHora label="Inicio receso" value={asistForm.receso_inicio} onChange={setAsistCampo('receso_inicio')} />
                <CampoHora label="Fin receso" value={asistForm.receso_fin} onChange={setAsistCampo('receso_fin')} />
              </div>
              <CampoHora label="Hora salida" value={asistForm.hora_salida} onChange={setAsistCampo('hora_salida')} />
            </div>
            {asistErr && <p className="text-xs text-red-500">{asistErr}</p>}
            <div className="flex gap-3">
              <button onClick={() => setAsistModal(null)} className="flex-1 h-10 border border-slate-300 rounded-xl text-sm text-slate-600 hover:bg-slate-50">Cancelar</button>
              <button onClick={saveAsist} disabled={asistSaving}
                className="flex-1 h-10 bg-red-600 hover:bg-red-700 text-white font-semibold rounded-xl text-sm transition-colors">
                {asistSaving ? 'Guardando…' : 'Guardar'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: QR */}
      {qrWorker && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4" onClick={() => setQrWorker(null)}>
          <div className="w-full max-w-xs bg-white rounded-2xl shadow-2xl p-6 text-center space-y-4" onClick={(e) => e.stopPropagation()}>
            <h3 className="font-bold text-slate-800 text-lg">{qrWorker.nombre}</h3>
            {qrWorker.cargo && <p className="text-sm text-slate-500 -mt-2">{qrWorker.cargo}</p>}
            {!qrDataUrl ? (
              <p className="text-sm text-slate-400 animate-pulse">Generando QR…</p>
            ) : qrDataUrl === 'error' ? (
              <p className="text-sm text-red-500">Error al generar QR</p>
            ) : (
              <img src={qrDataUrl} alt="QR" className="mx-auto w-56 h-56 rounded-xl" />
            )}
            <div className="flex gap-3">
              <button onClick={() => setQrWorker(null)} className="flex-1 h-10 border border-slate-300 rounded-xl text-sm text-slate-600 hover:bg-slate-50">Cerrar</button>
              <button onClick={printQr} disabled={!qrDataUrl || qrDataUrl === 'error'}
                className="flex-1 h-10 bg-red-600 hover:bg-red-700 text-white font-semibold rounded-xl text-sm transition-colors">
                <i className="fa-solid fa-print mr-2" />Imprimir
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
