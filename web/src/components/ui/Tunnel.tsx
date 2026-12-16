export function Tunnel() {
  return (
    <div aria-hidden="true" className="tunnel">
      {[1, 2, 3, 4, 5, 6].map((n) => (
        <i key={n} />
      ))}
    </div>
  )
}
