import { describe, expect, it } from 'vitest'
import { safeRedirect, validateEmail, validatePassword } from './validation'

describe('validateEmail', () => {
  it('acepta un correo normal, con espacios alrededor', () => {
    expect(validateEmail('  ana@correo.cu ')).toBeNull()
  })
  it('rechaza vacío e incompleto', () => {
    expect(validateEmail('')).toBe('Escribe tu correo')
    expect(validateEmail('ana@correo')).not.toBeNull()
    expect(validateEmail('ana correo.cu')).not.toBeNull()
  })
})

describe('validatePassword', () => {
  it('exige entre 8 y 128 caracteres', () => {
    expect(validatePassword('12345678', 'register')).toBeNull()
    expect(validatePassword('1234567', 'register')).toBe('Usa al menos 8 caracteres')
    expect(validatePassword('a'.repeat(129), 'register')).toBe('Usa 128 caracteres como máximo')
  })
  it('pide la contraseña si está vacía', () => {
    expect(validatePassword('', 'login')).toBe('Escribe tu contraseña')
  })
})

describe('safeRedirect', () => {
  it('deja pasar rutas internas', () => {
    expect(safeRedirect('/cuenta/dispositivos')).toBe('/cuenta/dispositivos')
  })
  it('bloquea destinos externos y rutas de acceso', () => {
    expect(safeRedirect('https://malo.example')).toBe('/cuenta')
    expect(safeRedirect('//malo.example')).toBe('/cuenta')
    expect(safeRedirect('/\\malo.example')).toBe('/cuenta')
    expect(safeRedirect('/entrar')).toBe('/cuenta')
    expect(safeRedirect(undefined)).toBe('/cuenta')
  })
})
