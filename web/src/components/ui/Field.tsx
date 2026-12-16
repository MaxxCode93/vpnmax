import { useId, type InputHTMLAttributes } from 'react'
import { cx } from '@/lib/cx'

interface FieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string
  error?: string | null
  hint?: string
}

export function Field({ label, error, hint, id, className, ...rest }: FieldProps) {
  const autoId = useId()
  const inputId = id ?? autoId
  const messageId = `${inputId}-message`
  const message = error ?? hint

  return (
    <div>
      <label htmlFor={inputId} className="mb-2 block text-sm font-semibold">
        {label}
      </label>
      <input
        id={inputId}
        aria-invalid={error ? true : undefined}
        aria-describedby={message ? messageId : undefined}
        className={cx(
          'h-12 w-full rounded-sm border bg-ink px-4 text-base text-fg placeholder:text-faint',
          'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ice',
          error ? 'border-coral' : 'border-line',
          className,
        )}
        {...rest}
      />
      {message && (
        <p id={messageId} className={cx('mt-2 text-sm', error ? 'text-coral' : 'text-muted')}>
          {message}
        </p>
      )}
    </div>
  )
}
