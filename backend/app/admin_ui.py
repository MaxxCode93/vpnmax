"""Piezas visuales del panel admin: tema, maqueta, componentes y utilidades de formato.

Mismo lenguaje que la app ("tinta y señal"): negro tinta, verde lima como señal,
coral para peligro, ámbar para aviso, hielo para información. Sin build de frontend:
HTML + CSS + un poco de JS inline.
"""
import html
from datetime import datetime

from fastapi import Response

CSS = """
:root{color-scheme:dark;
  --ink:#07090c;--panel:#0d1116;--panel2:#121821;--line:#1b232e;--line2:#263140;
  --signal:#c8ff3d;--on-signal:#0b1200;--coral:#ff6b5e;--amber:#ffb84d;--ice:#6cc8ff;
  --text:#eef2f6;--muted:#8d99a8;--faint:#5b6674;}
*{box-sizing:border-box}
html{scroll-behavior:smooth}
body{margin:0;min-height:100vh;font:14px/1.55 ui-sans-serif,-apple-system,"Segoe UI",Roboto,sans-serif;color:var(--text);
  background:radial-gradient(circle at 1px 1px,rgba(255,255,255,.045) 1px,transparent 0) 0 0/22px 22px,
  radial-gradient(900px 420px at 85% -8%,rgba(200,255,61,.07),transparent 70%),var(--ink)}
a{color:var(--signal);text-decoration:none}
.shell{display:grid;grid-template-columns:236px 1fr;min-height:100vh}
aside{position:sticky;top:0;height:100vh;padding:22px 14px;border-right:1px solid var(--line);
  background:linear-gradient(180deg,rgba(13,17,22,.96),rgba(7,9,12,.96));display:flex;flex-direction:column;gap:6px}
.brand{display:flex;align-items:center;gap:10px;padding:2px 10px 18px;font-weight:900;letter-spacing:2.4px;font-size:14px}
.pulse{width:10px;height:10px;border-radius:50%;background:var(--signal);box-shadow:0 0 0 0 rgba(200,255,61,.6);animation:p 2.4s infinite}
@keyframes p{70%{box-shadow:0 0 0 9px rgba(200,255,61,0)}100%{box-shadow:0 0 0 0 rgba(200,255,61,0)}}
nav a{display:flex;align-items:center;gap:10px;padding:10px 12px;border-radius:12px;color:var(--muted);font-weight:600;font-size:13px}
nav a:hover{background:var(--panel2);color:var(--text)}
nav a.on{background:rgba(200,255,61,.10);color:var(--signal);box-shadow:inset 0 0 0 1px rgba(200,255,61,.25)}
nav a .n{margin-left:auto;min-width:20px;text-align:center;padding:1px 7px;border-radius:999px;font-size:11px;font-weight:800;
  background:var(--coral);color:#1a0603}
nav a .n.zero{display:none}
.side-foot{margin-top:auto;padding:10px}
main{padding:28px clamp(16px,3vw,40px) 60px;max-width:1280px;width:100%}
h1{margin:0 0 4px;font-size:24px;font-weight:900;letter-spacing:-.4px}
.sub{color:var(--muted);margin:0 0 22px;font-size:13px}
h2{margin:30px 0 12px;font-size:12px;letter-spacing:1.8px;text-transform:uppercase;color:var(--muted);font-weight:800}
.btn{cursor:pointer;border:0;border-radius:12px;padding:9px 14px;font-weight:800;font-size:12.5px;background:var(--signal);
  color:var(--on-signal);transition:transform .12s,filter .12s}
.btn:hover{filter:brightness(1.07);transform:translateY(-1px)}
.btn.ghost{background:var(--panel2);color:var(--text);border:1px solid var(--line2)}
.btn.warn{background:rgba(255,107,94,.14);color:var(--coral);border:1px solid rgba(255,107,94,.4)}
.btn.tiny{padding:6px 10px;font-size:11.5px;border-radius:10px}
.btn:disabled{opacity:.5;cursor:default}
input,select,textarea{font:inherit;font-size:13px;color:var(--text);background:var(--ink);border:1px solid var(--line2);
  border-radius:11px;padding:8px 10px;outline:0;max-width:100%}
input:focus,select:focus,textarea:focus{border-color:var(--signal);box-shadow:0 0 0 3px rgba(200,255,61,.12)}
.stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:12px}
.stat{padding:15px 17px;border-radius:18px;border:1px solid var(--line);background:linear-gradient(160deg,var(--panel2),var(--panel))}
.stat b{display:block;font-size:27px;font-weight:900;letter-spacing:-.6px;font-variant-numeric:tabular-nums}
.stat span{font-size:10.5px;letter-spacing:1.4px;text-transform:uppercase;color:var(--muted)}
.stat.hot{border-color:rgba(255,107,94,.5);box-shadow:0 0 0 1px rgba(255,107,94,.15),0 18px 50px -30px var(--coral)}
.stat.hot b{color:var(--coral)}
.stat.good b{color:var(--signal)}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(400px,1fr));gap:14px}
.card{border-radius:20px;padding:17px;border:1px solid var(--line);background:linear-gradient(165deg,var(--panel2),var(--panel))}
.card:hover{border-color:var(--line2)}
.card.req{border-color:rgba(255,184,77,.4)}
.who{display:flex;gap:12px;align-items:center;margin-bottom:10px}
.avatar{width:38px;height:38px;border-radius:12px;display:grid;place-items:center;font-weight:800;font-size:13px;
  background:rgba(200,255,61,.10);border:1px solid rgba(200,255,61,.3);color:var(--signal);flex:none}
.mail{font-weight:700;font-size:14px;word-break:break-all}
.small{font-size:11.5px;color:var(--muted)}
.badge{display:inline-flex;align-items:center;gap:6px;border-radius:999px;padding:3px 10px;font-size:10.5px;
  letter-spacing:1px;text-transform:uppercase;font-weight:800;white-space:nowrap}
.badge.ok{background:rgba(200,255,61,.12);color:var(--signal);border:1px solid rgba(200,255,61,.38)}
.badge.inf{background:rgba(108,200,255,.12);color:var(--ice);border:1px solid rgba(108,200,255,.4)}
.badge.warn{background:rgba(255,184,77,.12);color:var(--amber);border:1px solid rgba(255,184,77,.4)}
.badge.off{background:rgba(255,107,94,.12);color:var(--coral);border:1px solid rgba(255,107,94,.4)}
.badge.mute{background:var(--panel2);color:var(--muted);border:1px solid var(--line2)}
.bar{height:6px;border-radius:999px;background:var(--line);overflow:hidden;margin:11px 0 7px}
.bar>i{display:block;height:100%;border-radius:999px;background:linear-gradient(90deg,var(--signal),var(--ice))}
.bar.low>i{background:linear-gradient(90deg,var(--amber),var(--coral))}
.chips{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}
.chip{display:inline-flex;align-items:center;gap:6px;padding:4px 9px;border-radius:9px;font-size:11px;background:var(--panel2);
  border:1px solid var(--line2);color:var(--muted)}
.chip form{margin:0}.chip button{all:unset;cursor:pointer;color:var(--coral);font-size:10.5px}
.act{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:12px}
.fi{display:flex;gap:6px;align-items:center;margin:0}
hr{border:0;border-top:1px solid var(--line);margin:13px 0}
.kv{display:grid;grid-template-columns:auto 1fr;gap:3px 14px;font-size:12.5px;margin:8px 0}
.kv dt{color:var(--muted)}.kv dd{margin:0;word-break:break-word}
table{width:100%;border-collapse:collapse;font-size:12.5px}
th{text-align:left;font-size:10.5px;letter-spacing:1.3px;text-transform:uppercase;color:var(--muted);padding:8px 10px;
  border-bottom:1px solid var(--line2)}
td{padding:9px 10px;border-bottom:1px solid var(--line);vertical-align:middle}
tr:hover td{background:rgba(255,255,255,.015)}
.tbl{border:1px solid var(--line);border-radius:18px;background:var(--panel);overflow:auto}
.tabs{display:flex;gap:8px;flex-wrap:wrap;margin:0 0 16px}
.tab{padding:6px 12px;border-radius:999px;border:1px solid var(--line2);color:var(--muted);font-size:12px;font-weight:700}
.tab.on{background:rgba(200,255,61,.1);color:var(--signal);border-color:rgba(200,255,61,.4)}
.toast{margin-bottom:16px;padding:12px 16px;border-radius:14px;font-size:13px;background:rgba(200,255,61,.10);
  border:1px solid rgba(200,255,61,.4);color:var(--signal)}
.toast.bad{background:rgba(255,107,94,.10);border-color:rgba(255,107,94,.45);color:var(--coral)}
#live{position:fixed;right:18px;bottom:18px;z-index:20;display:none;padding:13px 16px;border-radius:16px;font-weight:700;
  background:var(--amber);color:#1c1200;box-shadow:0 20px 60px -20px #000;cursor:pointer}
.login{max-width:420px;margin:12vh auto 0;padding:28px;border-radius:26px;background:linear-gradient(170deg,var(--panel2),var(--ink));
  border:1px solid var(--line2);box-shadow:0 50px 120px -60px #000}
.login h1{font-size:26px}.stack{display:flex;flex-direction:column;gap:12px}.stack input{width:100%}
.empty{padding:26px;text-align:center;color:var(--muted);border:1px dashed var(--line2);border-radius:18px}
.right{margin-left:auto}
@media(max-width:860px){.shell{grid-template-columns:1fr}aside{position:static;height:auto;flex-direction:row;flex-wrap:wrap;
  padding:12px;border-right:0;border-bottom:1px solid var(--line)}.brand{padding:0 8px 0 4px}.side-foot{margin:0 0 0 auto;padding:0}
  nav{display:flex;flex-wrap:wrap;gap:4px}.grid{grid-template-columns:1fr}}
"""

JS = """
const live=document.getElementById('live');let base=null;
async function poll(){try{const r=await fetch('/admin/api/pending',{credentials:'same-origin',cache:'no-store'});
 if(!r.ok)return;const d=await r.json();
 document.querySelectorAll('.n[data-pend]').forEach(e=>{e.textContent=d.pending;e.classList.toggle('zero',!d.pending)});
 document.title=(d.pending?'('+d.pending+') ':'')+document.title.replace(/^\\(\\d+\\)\\s/,'');
 if(base!==null&&d.pending>base&&live){live.textContent='Nueva solicitud de compra · ver';live.style.display='block';}
 base=d.pending;}catch(e){}}
if(live){live.addEventListener('click',()=>location.href='/admin/solicitudes');setInterval(poll,20000);poll();}
document.getElementById('q')?.addEventListener('input',e=>{const n=e.target.value.trim().toLowerCase();
 document.querySelectorAll('[data-email]').forEach(c=>{c.style.display=c.dataset.email.includes(n)?'':'none'})});
document.querySelectorAll('form').forEach(f=>f.addEventListener('submit',()=>{const b=f.querySelector('button');
 if(b){setTimeout(()=>b.disabled=true,0);setTimeout(()=>b.disabled=false,2500)}}));
document.querySelectorAll('form[data-confirm]').forEach(f=>f.addEventListener('submit',e=>{if(!confirm(f.dataset.confirm))e.preventDefault()}));
"""

NAV = [
    ("/admin", "Resumen", "resumen"),
    ("/admin/solicitudes", "Solicitudes", "solicitudes"),
    ("/admin/clientes", "Clientes", "clientes"),
    ("/admin/planes", "Planes", "planes"),
    ("/admin/actividad", "Actividad", "actividad"),
    ("/admin/sistema", "Sistema", "sistema"),
]

HEADERS = {
    "Content-Security-Policy": (
        "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'; "
        "form-action 'self'; base-uri 'none'; frame-ancestors 'none'"
    ),
    "X-Frame-Options": "DENY",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
    "X-Robots-Tag": "noindex, nofollow",
    "Cache-Control": "no-store",
}


def esc(value: object) -> str:
    return html.escape(str(value if value is not None else ""))


def gb(value: float | int | None) -> str:
    if value is None:
        return "—"
    return f"{value:.2f} GB" if value < 10 else f"{value:.0f} GB"


def cup(value: int | None) -> str:
    return f"{int(value or 0):,}".replace(",", " ") + " CUP"


def ago(moment: datetime | None) -> str:
    """'hace 5 min' a partir de un instante UTC ingenuo."""
    if moment is None:
        return "—"
    secs = int((datetime.utcnow() - moment).total_seconds())
    if secs < 45:
        return "ahora"
    if secs < 3600:
        return f"hace {secs // 60} min"
    if secs < 86400:
        return f"hace {secs // 3600} h"
    return f"hace {secs // 86400} d"


def stamp(moment: datetime | None) -> str:
    return moment.strftime("%Y-%m-%d %H:%M") + " UTC" if moment else "—"


def badge(kind: str, text: str) -> str:
    return f'<span class="badge {kind}">{esc(text)}</span>'


STATUS_BADGE = {
    "pending": ("warn", "pendiente"),
    "approved": ("ok", "aprobada"),
    "rejected": ("off", "rechazada"),
    "cancelled": ("mute", "cancelada"),
}


def status_badge(status: str) -> str:
    kind, text = STATUS_BADGE.get(status, ("mute", status))
    return badge(kind, text)


def page(title: str, body: str, active: str = "", pending: int = 0, authed: bool = True) -> Response:
    if authed:
        links = "".join(
            f'<a href="{href}" class="{"on" if key == active else ""}">{label}'
            + (f'<span class="n{" zero" if not pending else ""}" data-pend>{pending}</span>' if key == "solicitudes" else "")
            + "</a>"
            for href, label, key in NAV
        )
        shell = f"""<div class="shell"><aside>
<div class="brand"><span class="pulse"></span>VPN MAX</div><nav>{links}</nav>
<div class="side-foot"><form method="post" action="/admin/logout" style="margin:0"><button class="btn ghost tiny">Salir</button></form></div>
</aside><main>{body}</main></div><div id="live"></div>"""
    else:
        shell = body
    doc = (f'<!doctype html><html lang="es"><head><meta charset="utf-8">'
           f'<meta name="viewport" content="width=device-width,initial-scale=1">'
           f'<title>VPN Max · {esc(title)}</title><style>{CSS}</style></head><body>{shell}<script>{JS}</script></body></html>')
    return Response(content=doc, media_type="text/html", headers=HEADERS)


def toast(aviso: str | None, mal: bool = False) -> str:
    return f'<div class="toast{" bad" if mal else ""}">{esc(aviso)}</div>' if aviso else ""


def stat(label: str, value: object, tone: str = "") -> str:
    return f'<div class="stat {tone}"><span>{esc(label)}</span><b>{esc(value)}</b></div>'


def empty(text: str) -> str:
    return f'<div class="empty">{esc(text)}</div>'


def hidden_back(path: str) -> str:
    return f'<input type="hidden" name="volver" value="{esc(path)}">'
