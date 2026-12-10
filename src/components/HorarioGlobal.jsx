import { useEffect, useState } from 'react'

const DIAS = [['1', 'Lunes'], ['2', 'Martes'], ['3', 'Miércoles'], ['4', 'Jueves'], ['5', 'Viernes'], ['6', 'Sábado'], ['0', 'Domingo']]

const inputCls ='w-full border border-slate-300 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-red-500 bg-white'

function CampoHora({ label, value, onChange }) {
  return (
    <div>
      <label className="block text-xs text-slate-500 mb-1">{label}</label>
      <input type="time" value={value} onChange={onChange} className={inputCls} />
    </div>
  )
}

// Horario Lun–Vie aplicable a todos o a algunos, y receso global de doble turno
export default function HorarioGlobal({ trabajadores, config, llamar, onGuardado }) {
  const [form, setForm] = useState(config)
  const [seleccion, setSeleccion] = useState(null)
  const [aplicando, setAplicando] = useState(false)
  const [guardandoReceso, setGuardandoReceso] = useState(false)
  const [msg, setMsg] = useState(null)
  const [err, setErr] = useState(null)

  useEffect(() => { setForm(config) }, [config])

  const activos = trabajadores.filter((w) => w.activo)
  // Por defecto, todos los activos
  const elegidos = seleccion ?? new Set(activos.map((w) => w.id))
  const todos = activos.length > 0 && activos.every((w) => elegidos.has(w.id))

  const toggle = (id) => {
    const s = new Set(elegidos)
    s.has(id) ? s.delete(id) : s.add(id)
    setSeleccion(s)
  }

  const setDia = (d, k) => (v) => setForm((f) => ({ ...f, dias: { ...f.dias, [d]: { ...f.dias[d], [k]: v } } }))

  const copiarLunes = () => setForm((f) => ({
    ...f,
    dias: Object.fromEntries(Object.entries(f.dias).map(([d, x]) => [d, { ...x, ingreso: f.dias['1'].ingreso, salida: f.dias['1'].salida }])),
  }))
  const setTurno = (i, k) => (e) => setForm((f) => ({
    ...f, receso_turnos: f.receso_turnos.map((t, j) => (j === i ? { ...t, [k]: e.target.value } : t)),
  }))

  const avisar = (texto) => { setErr(null); setMsg(texto); setTimeout(() => setMsg(null), 4000) }

  const aplicarHorario = async () => {
    const n = elegidos.size
    if (!confirm(`Se reemplazará el horario de ${n} trabajador${n !== 1 ? 'es' : ''} por este. ¿Continuar?`)) return
    setAplicando(true); setErr(null); setMsg(null)
    try {
      await llamar('/api/configuracion', { method: 'PUT', body: JSON.stringify(form) })
      const { actualizados } = await llamar('/api/trabajadores/horario', {
        method: 'POST', body: JSON.stringify({ ids: [...elegidos], dias: form.dias }),
      })
      avisar(`Horario aplicado a ${actualizados} trabajador${actualizados !== 1 ? 'es' : ''}`)
      onGuardado()
    } catch (e) { setErr(e.message) }
    finally { setAplicando(false) }
  }

  const guardarReceso = async () => {
    setGuardandoReceso(true); setErr(null); setMsg(null)
    try {
      await llamar('/api/configuracion', { method: 'PUT', body: JSON.stringify(form) })
      avisar(form.receso_activo ? 'Receso global guardado' : 'Receso global desactivado')
      onGuardado()
    } catch (e) { setErr(e.message) }
    finally { setGuardandoReceso(false) }
  }

  return (
    <div>
      <div className="mb-5">
        <h3 className="flex items-center gap-2.5 font-bold text-slate-900 text-lg"><span className="w-1.5 h-5 rounded-full bg-red-600" />Horarios globales</h3>
        <p className="text-xs text-slate-500 mt-1 ml-4">Un mismo horario para todos o para los que elijas</p>
      </div>

      {msg && <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-emerald-700 text-sm mb-4">{msg}</div>}
      {err && <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-red-700 text-sm mb-4">{err}</div>}

      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm grid md:grid-cols-2 md:divide-x divide-y md:divide-y-0 divide-slate-200">
        {/* Entrada y salida por día */}
        <div className="p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-semibold text-slate-700">
              <i className="fa-solid fa-clock mr-2 text-red-600" />Entrada y salida por día
            </p>
            <button type="button" onClick={copiarLunes} disabled={!form.dias['1'].ingreso || !form.dias['1'].salida}
              className="text-xs font-semibold text-red-600 hover:text-red-700 disabled:opacity-40">
              Copiar lunes a todos
            </button>
          </div>
          <div className="space-y-2">
            <div className="grid grid-cols-[6.5rem_1fr_1fr] gap-2 text-xs text-slate-500">
              <span>Día</span><span>Ingreso</span><span>Salida</span>
            </div>
            {DIAS.map(([d, nombre]) => {
              const x = form.dias[d]
              const opcional = d === '6' || d === '0'
              return (
                <div key={d} className="grid grid-cols-[6.5rem_1fr_1fr] gap-2 items-center">
                  {opcional ? (
                    <label className="flex items-center gap-2 cursor-pointer select-none text-sm text-slate-700">
                      <input type="checkbox" checked={x.trabaja} onChange={(e) => setDia(d, 'trabaja')(e.target.checked)}
                        className="w-4 h-4 accent-red-600" />
                      {nombre}
                    </label>
                  ) : <span className="text-sm text-slate-700">{nombre}</span>}
                  {x.trabaja ? (
                    <>
                      <input type="time" value={x.ingreso} onChange={(e) => setDia(d, 'ingreso')(e.target.value)} className={`${inputCls} py-2`} />
                      <input type="time" value={x.salida} onChange={(e) => setDia(d, 'salida')(e.target.value)} className={`${inputCls} py-2`} />
                    </>
                  ) : <span className="col-span-2 text-xs text-slate-400">No trabaja</span>}
                </div>
              )
            })}
          </div>
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-xs font-semibold text-slate-600">Aplicar a</label>
              <button type="button" onClick={() => setSeleccion(todos ? new Set() : new Set(activos.map((w) => w.id)))}
                className="text-xs font-semibold text-red-600 hover:text-red-700">
                {todos ? 'Quitar todos' : 'Elegir todos'}
              </button>
            </div>
            {activos.length === 0 ? (
              <p className="text-xs text-slate-400">No hay trabajadores activos</p>
            ) : (
              <div className="flex flex-wrap gap-1.5 max-h-32 overflow-y-auto">
                {activos.map((w) => (
                  <button type="button" key={w.id} onClick={() => toggle(w.id)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors ${elegidos.has(w.id) ? 'bg-red-600 text-white' : 'bg-slate-100 text-slate-500 hover:bg-slate-200'}`}>
                    {w.nombre}
                  </button>
                ))}
              </div>
            )}
          </div>
          <button onClick={aplicarHorario} disabled={aplicando || !elegidos.size}
            className="w-full h-10 bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white text-sm font-semibold rounded-xl transition-colors">
            {aplicando ? 'Aplicando…' : `Aplicar a ${elegidos.size} trabajador${elegidos.size !== 1 ? 'es' : ''}`}
          </button>
        </div>

        {/* Receso de doble turno */}
        <div className="p-5 sm:p-6 space-y-4">
          <p className="text-sm font-semibold text-slate-700">
            <i className="fa-solid fa-mug-hot mr-2 text-amber-600" />Receso (doble turno)
          </p>
          <label className="flex items-center gap-2 cursor-pointer select-none">
            <input type="checkbox" checked={form.receso_activo} onChange={(e) => setForm((f) => ({ ...f, receso_activo: e.target.checked }))}
              className="w-4 h-4 accent-amber-500" />
            <span className="text-sm text-slate-700">Activar receso global</span>
          </label>
          {form.receso_turnos.map((t, i) => (
            <div key={i} className={form.receso_activo ? '' : 'opacity-50'}>
              <p className="text-xs font-semibold text-slate-600 mb-1.5">Turno {i + 1}</p>
              <div className="grid grid-cols-2 gap-3">
                <CampoHora label="Inicio" value={t.inicio} onChange={setTurno(i, 'inicio')} />
                <CampoHora label="Fin" value={t.fin} onChange={setTurno(i, 'fin')} />
              </div>
            </div>
          ))}
          <p className="text-xs text-slate-400">
            Todos pueden tomar cualquiera de los dos turnos. El sistema detecta cuál tomó cada uno según la hora en que marcó su receso.
          </p>
          <button onClick={guardarReceso} disabled={guardandoReceso}
            className="w-full h-10 bg-amber-500 hover:bg-amber-600 disabled:opacity-50 text-white text-sm font-semibold rounded-xl transition-colors">
            {guardandoReceso ? 'Guardando…' : 'Guardar receso'}
          </button>
        </div>
      </div>
    </div>
  )
}
