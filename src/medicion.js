// Medición de MiLocal con el píxel de Meta (1666055125161793).
// Eventos: PageView, ViewContent (páginas de rubro), EmpezarGratis, Contact (WhatsApp),
// StartTrial (alta de cuenta, navegador + servidor deduplicados) y Subscribe (solo servidor, en el webhook de pagos).

const CLAVE = 'ml_origen';
const CAMPOS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'fbclid'];

export function track(nombre, datos = {}, eventID) {
  if (!window.fbq) return;
  const propio = nombre === 'EmpezarGratis';
  window.fbq(propio ? 'trackCustom' : 'track', nombre, datos, eventID ? { eventID } : undefined);
}

const cookie = (n) => document.cookie.match(new RegExp('(?:^|; )' + n + '=([^;]*)'))?.[1] || null;

export function guardarOrigen() {
  const p = new URLSearchParams(location.search), o = {};
  CAMPOS.forEach((k) => { const v = p.get(k); if (v) o[k] = v.slice(0, 300); });
  if (!Object.keys(o).length) return;
  o.landing = location.pathname;
  o.visto_at = new Date().toISOString();
  if (o.fbclid) o.fbc = `fb.1.${Date.now()}.${o.fbclid}`;
  try { localStorage.setItem(CLAVE, JSON.stringify(o)); } catch {}
}

export function leerOrigen() {
  let o = {};
  try { o = JSON.parse(localStorage.getItem(CLAVE) || '{}'); } catch {}
  return { ...o, fbc: cookie('_fbc') || o.fbc || null, fbp: cookie('_fbp') };
}

let ultima = null;
function pagina() {
  // La app pasa "/" a "/home" apenas arranca: es la misma página, no se cuenta dos veces
  const ruta = location.pathname === '/' ? '/home' : location.pathname;
  if (ruta === ultima) return;
  ultima = ruta;
  track('PageView');
  if (/^\/(sistema-para-|control-de-stock)/.test(ultima)) track('ViewContent', { content_name: ultima });
}

export function iniciarMedicion() {
  if (window.__mlMedicion) return;
  window.__mlMedicion = true;
  guardarOrigen();
  for (const m of ['pushState', 'replaceState']) {
    const original = history[m];
    history[m] = function (...a) { const r = original.apply(this, a); pagina(); return r; };
  }
  addEventListener('popstate', pagina);
  pagina();
  document.addEventListener('click', (e) => {
    const el = e.target.closest?.('a,button');
    if (!el) return;
    if (/wa\.me|api\.whatsapp\.com/.test(el.href || '')) track('Contact', { method: 'whatsapp', page: location.pathname });
    else if (/empezar gratis|empezar ahora|crear mi cuenta gratis|prob[aá].*gratis|probar 7 d[ií]as/i.test(el.textContent || '')) track('EmpezarGratis', { page: location.pathname });
  }, true);
}

/**
 * Alta de una cuenta nueva (solo el dueño, justo después de crear su primer negocio).
 * - StartTrial en el navegador con event_id trial_<usuario>; el servidor manda el mismo id y Meta cuenta uno solo.
 * - Guarda de dónde vino (UTM, fbclid, fbc, fbp) junto al negocio, en una tabla que solo ve el dueño.
 * Nunca rompe el alta: cualquier error se ignora.
 */
export async function registrarAlta({ supabase, funcUrl, negocioId, userId, accessToken }) {
  try {
    const clave = `ml_trial_${userId}`;
    try { if (localStorage.getItem(clave)) return; localStorage.setItem(clave, '1'); } catch {}

    const eventID = `trial_${userId}`;
    track('StartTrial', { value: 0, currency: 'ARS' }, eventID);

    const o = leerOrigen();
    const fila = { negocio_id: negocioId, user_id: userId };
    for (const k of [...CAMPOS, 'fbc', 'fbp', 'landing', 'visto_at']) if (o[k]) fila[k] = o[k];
    await supabase.from('negocio_origen').insert(fila);

    if (accessToken) {
      await fetch(`${funcUrl}/meta-capi`, {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + accessToken, 'Content-Type': 'application/json' },
        body: JSON.stringify({ evento: 'StartTrial', negocio_id: negocioId, event_source_url: location.href.split('?')[0] }),
        keepalive: true,
      });
    }
  } catch (e) {
    console.warn('medición del alta:', e);
  }
}
