# Diseño de la web VPN Max

Identidad **"tinta y señal"**, heredada de la app (`Theme.kt`). Vista en vivo: `npm run dev` y abrir `/diseno`.

## Idea

Fondo casi negro, superficies grafito y **un solo color de señal** (lima eléctrica) que significa
"protegido / todo bien". El coral es peligro o desconexión, el ámbar aviso o en curso, el hielo información.
El elemento memorable es la señal: el punto lima que late cuando el servicio responde.
Todo lo demás se mantiene quieto y sobrio.

## Color

| Token | Hex | Uso |
|---|---|---|
| `ink` | `#07080A` | Fondo |
| `panel` | `#101215` | Superficie |
| `panel-hi` | `#171A20` | Superficie elevada |
| `line` / `line-soft` | `#242933` / `#1A1E26` | Bordes |
| `slate` | `#2B3550` | Acento frío |
| `signal` / `on-signal` | `#B6F23B` / `#0B1203` | Señal y texto sobre ella |
| `coral` | `#FF6A55` | Peligro, desconexión |
| `amber` | `#FFB547` | Aviso, en curso |
| `ice` | `#8FD3FF` | Información y foco de teclado |
| `fg` / `muted` / `faint` | `#F4F6F8` / `#9097A6` / `#5D6575` | Texto |

Radios (iguales a la app): 8, 12, 18, 24 y 30 px (`rounded-xs` a `rounded-xl`).

## Tipografía

- **Schibsted Grotesk** (variable): titulares y texto de interfaz. Titulares en peso 900 con tracking negativo.
- **Martian Mono** (variable): solo cifras y datos técnicos (consumo, IP, tiempos).
- Líneas de texto por debajo de 80 caracteres (`max-w-prose`).

## Reglas

- El lima solo significa "bien". Los botones primarios lo usan porque son la acción positiva; no decorar con él.
- Nada de etiquetas en mayúsculas, textos con flecha `→` ni subrayar una sola palabra de un titular.
- Movimiento solo donde informa (el latido del estado) y siempre bajo `motion-safe`.
- Foco visible: contorno hielo de 2 px con separación.
- Mínimo 360 px de ancho; objetivos táctiles de al menos 40 px de alto.
- Textos: sentencia en minúscula salvo la inicial, el botón nombra la acción ("Comprar plan"), los errores
  dicen qué pasó y qué hacer, sin disculpas, y la misma acción se llama igual en todo el flujo.

## Componentes de W0

`Button` (primary, ghost, danger; md, lg; `buttonClasses()` para enlaces), `Panel`, `StatusDot`
(ok, warn, bad, idle), `Wordmark`, `AppShell`.

## Componentes de W1

`Field` (etiqueta arriba, error en coral y `aria-invalid`, ayuda en gris), `AuthForm` (entrar y registrarse),
cabecera con "Entrar" o "Mi cuenta".

Reglas de formularios: validar al enviar (no mientras se escribe), un mensaje por campo que diga cómo arreglarlo
("Usa al menos 8 caracteres"), el error general del servidor en una caja con borde coral y `role="alert"`,
botón que nombra la acción y cambia a gerundio mientras trabaja ("Entrando…"), opción para mostrar la contraseña,
`autocomplete` correcto para que el gestor de contraseñas funcione.

## Componentes de W2 (pantalla "Tu cuenta")

- **Cifra principal:** los GB disponibles van grandes, en Martian Mono, con la unidad "GB" aparte y más pequeña.
  Es el dato que la persona viene a ver: ocupa el centro del panel del plan.
- **Barra de consumo** (`UsageGauge`, `role="meter"`): estática, 8 px, lima hasta el 85 %, ámbar desde ahí y coral al 100 %.
  Debajo, "Usaste X GB" a la izquierda y el porcentaje a la derecha, en mono pequeño.
- **Estado del plan:** punto y texto arriba a la derecha del panel (Plan activo, Vence pronto, Sin saldo, Ilimitado,
  Sin plan activo). El lima del punto de "Plan activo" no significa "conectado": la web no sabe si la VPN está conectada.
- **Compra pendiente:** panel con filo ámbar a la izquierda (ámbar = en curso).
- **Dispositivos:** lista con separadores finos, no tarjetas; la IP del túnel a la derecha en mono. Los revocados van
  en un `<details>` atenuado.
- **Jerarquía de la pantalla:** un solo panel grande (el plan), una franja de aviso solo si hace falta y una lista simple.
  Evitar convertir cada sección en una tarjeta igual.
