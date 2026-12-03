import { query } from '../../../lib/db.js'
import { esHora, aMin } from '../../../lib/tiempo.js'
import { json, leerJson } from '../../../lib/http.js'

const NOMBRES = { 1: 'lunes', 2: 'martes', 3: 'miércoles', 4: 'jueves', 5: 'viernes', 6: 'sábado', 0: 'domingo' }

// Aplicar un horario por día a varios trabajadores a la vez.
// Lun–Vie: el horario más repetido queda como base y los demás días como excepciones.
export const POST = async ({ request }) => {
  const { ids, dias } = await leerJson(request)
  const lista = Array.isArray(ids) ? ids.map(Number).filter(Number.isInteger) : []
  if (!lista.length) return json({ error: 'Elige al menos un trabajador' }, 400)

  const dia = (d) => ({ trabaja: d === '6' || d === '0' ? !!dias?.[d]?.trabaja : true, ingreso: dias?.[d]?.ingreso, salida: dias?.[d]?.salida })
  for (const d of ['1', '2', '3', '4', '5', '6', '0']) {
    const x = dia(d)
    if (!x.trabaja) continue
    if (!esHora(x.ingreso) || !esHora(x.salida)) return json({ error: `Completa el ingreso y la salida del ${NOMBRES[d]}` }, 400)
    if (aMin(x.salida) <= aMin(x.ingreso)) return json({ error: `La salida del ${NOMBRES[d]} debe ser después del ingreso` }, 400)
  }

  const semana = ['1', '2', '3', '4', '5'].map((d) => [d, dia(d)])
  const conteo = {}
  semana.forEach(([, x]) => { const k = `${x.ingreso}|${x.salida}`; conteo[k] = (conteo[k] || 0) + 1 })
  const [baseIngreso, baseSalida] = Object.entries(conteo).sort((a, b) => b[1] - a[1])[0][0].split('|')
  const excepciones = Object.fromEntries(
    semana.filter(([, x]) => x.ingreso !== baseIngreso || x.salida !== baseSalida)
      .map(([d, x]) => [d, { hora_ingreso: x.ingreso, hora_salida: x.salida }])
  )
  const sab = dia('6'), dom = dia('0')

  const r = await query('UPDATE trabajadores SET ? WHERE id IN (?)', [{
    hora_ingreso: baseIngreso, hora_salida: baseSalida,
    excepciones_horario: Object.keys(excepciones).length ? JSON.stringify(excepciones) : null,
    trabaja_sabado: sab.trabaja ? 1 : 0,
    hora_ingreso_sabado: sab.trabaja ? sab.ingreso : null, hora_salida_sabado: sab.trabaja ? sab.salida : null,
    trabaja_domingo: dom.trabaja ? 1 : 0,
    hora_ingreso_domingo: dom.trabaja ? dom.ingreso : null, hora_salida_domingo: dom.trabaja ? dom.salida : null,
  }, lista])
  return json({ actualizados: r.affectedRows })
}
