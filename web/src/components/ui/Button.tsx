import type { ButtonHTMLAttributes } from 'react'
import { cx } from '@/lib/cx'

export type ButtonVariant = 'primary' | 'ghost' | 'danger'
export type ButtonSize = 'md' | 'lg'

const variants: Record<ButtonVariant, string> = {
  primary: 'bg-signal text-on-signal hover:brightness-110',
  ghost: 'border border-line text-fg hover:bg-panel-hi',
  danger: 'bg-coral text-ink hover:brightness-110',
}

const sizes: Record<ButtonSize, string> = {
  md: 'h-10 px-4 text-sm',
  lg: 'h-12 px-6 text-base',
}

/** Clases de botón reutilizables también para enlaces (<Link className={buttonClasses()}>). */
export function buttonClasses(variant: ButtonVariant = 'primary', size: ButtonSize = 'md'): string {
  return cx(
    'inline-flex items-center justify-center rounded-full font-bold transition active:scale-95',
    'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ice',
    'disabled:cursor-not-allowed disabled:opacity-50',
    variants[variant],
    sizes[size],
  )
}

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant
  size?: ButtonSize
}

export function Button({
  variant = 'primary',
  size = 'md',
  className,
  type = 'button',
  ...rest
}: ButtonProps) {
  return <button type={type} className={cx(buttonClasses(variant, size), className)} {...rest} />
}
