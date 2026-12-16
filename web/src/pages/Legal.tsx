type Section = readonly [title: string, body: string]

const privacy: Section[] = [
  ['Datos de tu cuenta', 'Guardamos tu correo, una versión cifrada (hash) de tu contraseña, la fecha de registro y tu último acceso.'],
  ['Dispositivos', 'Guardamos el nombre de cada dispositivo, su plataforma, su IP dentro del túnel y las claves o credenciales necesarias para conectarlo.'],
  ['Consumo y compras', 'Guardamos los GB usados, en total y por día, y tus solicitudes de compra con el contacto y la nota que escribas.'],
  ['Registros del servidor', 'El servidor y sus componentes pueden generar registros técnicos de las conexiones.'],
  ['Tus opciones', 'Para consultar o borrar tus datos, escribe al administrador del servicio.'],
]

const terms: Section[] = [
  ['El servicio', 'VPN Max ofrece acceso a una red privada virtual según los GB, días y dispositivos de tu plan.'],
  ['Activación y pago', 'Los precios se muestran en CUP. El plan se activa cuando un administrador aprueba la solicitud.'],
  ['Uso aceptable', 'No uses el servicio para actividades ilegales, envío de spam o ataques a terceros. Podemos suspender cuentas que lo hagan.'],
  ['Tu cuenta', 'Eres responsable de tu contraseña y de tus archivos de configuración.'],
  ['Disponibilidad', 'No garantizamos que el servicio funcione sin interrupciones ni en todas las redes.'],
]

function LegalPage({ title, sections }: { title: string; sections: Section[] }) {
  return (
    <article className="max-w-2xl space-y-8">
      <h1 className="text-4xl font-black tracking-tight">{title}</h1>
      {sections.map(([heading, body]) => (
        <section key={heading}>
          <h2 className="text-xl font-bold tracking-tight">{heading}</h2>
          <p className="mt-2 max-w-prose text-muted">{body}</p>
        </section>
      ))}
    </article>
  )
}

export const Privacy = () => <LegalPage title="Privacidad" sections={privacy} />
export const Terms = () => <LegalPage title="Términos de uso" sections={terms} />
