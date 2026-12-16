const raw = import.meta.env.VITE_API_URL

/** URL base de la API, sin barra final. */
export const API_URL: string = (raw && raw.length > 0 ? raw : 'https://api.rhasoft.tech').replace(
  /\/+$/,
  '',
)
