import { query } from '../../../lib/db.js'
import { camposTrabajador } from '../../../lib/trabajadores.js'
import { json, leerJson } from '../../../lib/http.js'

const devolver = async (id) => {
  const [trabajador] = await query('SELECT * FROM trabajadores WHERE id = ?', [id])
  return trabajador ? json(trabajador) : json({ error: 'Trabajador no encontrado' }, 404)
}

// Editar datos y horarios
export const PUT = async ({ params, request }) => {
  const campos = camposTrabajador(await leerJson(request))
  if (!campos.nombre) return json({ error: 'Nombre requerido' }, 400)
  await query('UPDATE trabajadores SET ? WHERE id = ?', [campos, params.id])
  return devolver(params.id)
}

// Activar / desactivar
export const PATCH = async ({ params, request }) => {
  const { activo } = await leerJson(request)
  await query('UPDATE trabajadores SET activo = ? WHERE id = ?', [activo ? 1 : 0, params.id])
  return devolver(params.id)
}

// Eliminar el perfil. ?historial=conservar: se oculta y su QR deja de servir, sus marcaciones quedan en el historial.
// ?historial=borrar: se borra el perfil con todas sus marcaciones (no se puede deshacer).
export const DELETE = async ({ params, url }) => {
  const modo = url.searchParams.get('historial')
  if (!['conservar', 'borrar'].includes(modo)) return json({ error: 'Indica si se conserva o se borra el historial' }, 400)
  // Borrar todo también sirve para un eliminado que conservaba su historial ("Eliminar historial")
  const [w] = await query('SELECT id, eliminado FROM trabajadores WHERE id = ?', [params.id])
  if (!w || (modo === 'conservar' && w.eliminado)) return json({ error: 'Trabajador no encontrado' }, 404)
  if (modo === 'borrar') {
    await query('DELETE FROM trabajadores WHERE id = ?', [params.id])
  } else {
    await query(
      "UPDATE trabajadores SET eliminado = 1, activo = 0, qr_token = CONCAT('eliminado-', id, '-', UUID()) WHERE id = ?", [params.id]
    )
  }
  return json({ ok: true })
}
