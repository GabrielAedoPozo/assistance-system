import { aMin } from './tiempo.js'

// Estado del día según lo marcado: entrada → receso (inicio, fin) → salida
export const estadoDia = (a) => {
  if (!a) return 'sin_registro'
  if (a.hora_salida) return 'completo'
  if (a.receso_inicio && !a.receso_fin) return 'en_receso'
  return 'entrada'
}

// Horas entre entrada y salida, sin el receso marcado
export const calcHoras = ({ hora_entrada, hora_salida, receso_inicio, receso_fin }) => {
  let min = aMin(hora_salida) - aMin(hora_entrada)
  if (receso_inicio && receso_fin) min -= Math.max(0, aMin(receso_fin) - aMin(receso_inicio))
  return Math.max(0, min / 60)
}

// Horario de un trabajador para una fecha 'YYYY-MM-DD' (sáb/dom propios, excepciones Lun–Vie); null si no trabaja
export const horarioDelDia = (w, fecha) => {
  const dia = new Date(fecha + 'T00:00:00Z').getUTCDay()
  const par = (ingreso, salida) => (ingreso && salida ? { ingreso: ingreso.slice(0, 5), salida: salida.slice(0, 5) } : null)
  if (dia === 6) return w.trabaja_sabado ? par(w.hora_ingreso_sabado || w.hora_ingreso, w.hora_salida_sabado || w.hora_salida) : null
  if (dia === 0) return w.trabaja_domingo ? par(w.hora_ingreso_domingo || w.hora_ingreso, w.hora_salida_domingo || w.hora_salida) : null
  const ex = (typeof w.excepciones_horario === 'string' ? JSON.parse(w.excepciones_horario) : w.excepciones_horario)?.[String(dia)]
  return par(ex?.hora_ingreso || w.hora_ingreso, ex?.hora_salida || w.hora_salida)
}

// Minutos mínimos entre dos marcas del mismo día (evita el doble escaneo)
export const MINUTOS_ENTRE_MARCAS = 5

// Última marca del día: { tipo, nombre, hora }
export const ultimaMarca = (a) => {
  if (!a) return null
  const marcas = [
    ['entrada', 'ENTRADA', a.hora_entrada], ['receso_inicio', 'INICIO DE REFRIGERIO', a.receso_inicio],
    ['receso_fin', 'FIN DE REFRIGERIO', a.receso_fin], ['salida', 'SALIDA', a.hora_salida],
  ].filter(([, , h]) => h)
  const [tipo, nombre, hora] = marcas.at(-1) || []
  return tipo ? { tipo, nombre, hora: String(hora) } : null
}
