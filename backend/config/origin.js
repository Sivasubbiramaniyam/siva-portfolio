function isPrivateHostname(hostname) {
  if (!hostname) return false;
  const host = hostname.replace(/^\[|\]$/g, '');

  if (host === 'localhost' || host === '::1' || host.endsWith('.local')) return true;

  const v4 = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (v4) {
    const a = Number(v4[1]);
    const b = Number(v4[2]);
    return a === 10 ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      a === 127 ||
      (a === 169 && b === 254);
  }

  const lower = host.toLowerCase();
  return lower.startsWith('fc') || lower.startsWith('fd') || lower.startsWith('fe80');
}

function isLocalOrigin(origin) {
  try {
    return isPrivateHostname(new URL(origin).hostname);
  } catch {
    return false;
  }
}

// Localhost and private/LAN origins are trusted for local development (this
// includes testing from a phone on the same network). Deployed origins must
// still be listed in CONTACT_ALLOWED_ORIGIN. A missing/"*" config allows all.
function isAllowedOrigin(origin, configured = process.env.CONTACT_ALLOWED_ORIGIN) {
  if (!origin) return true;
  if (isLocalOrigin(origin)) return true;
  if (!configured || configured === '*') return true;
  return configured
    .split(',')
    .map(value => value.trim())
    .filter(Boolean)
    .includes(origin);
}

module.exports = { isAllowedOrigin, isLocalOrigin, isPrivateHostname };
