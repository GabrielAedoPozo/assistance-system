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
