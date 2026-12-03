const themeToggle = document.getElementById('themeToggle');
const savedTheme = localStorage.getItem('portfolioTheme');
if (savedTheme === 'light') {
  document.body.classList.add('light-theme');
  themeToggle.textContent = '☀';
  themeToggle.setAttribute('aria-label', 'Toggle dark theme');
}
themeToggle.addEventListener('click', () => {
  const isLight = document.body.classList.toggle('light-theme');
  localStorage.setItem('portfolioTheme', isLight ? 'light' : 'dark');
  themeToggle.textContent = isLight ? '☀' : '☾';
  themeToggle.setAttribute('aria-label', isLight ? 'Toggle dark theme' : 'Toggle light theme');
});

const obs = new IntersectionObserver((entries) => {
  entries.forEach(e => { if (e.isIntersecting) e.target.classList.add('visible'); });
}, { threshold: 0.1 });
document.querySelectorAll('.reveal').forEach(el => obs.observe(el));

const certModal = document.getElementById('certModal');
const certModalClose = document.getElementById('certModalClose');
const certModalImage = document.getElementById('certModalImage');
const certModalName = document.getElementById('certModalName');
const certModalDescription = document.getElementById('certModalDescription');
const certModalCertName = document.getElementById('certModalCertName');
const certModalSource = document.getElementById('certModalSource');
const certModalYear = document.getElementById('certModalYear');
let certModalTrigger = null;

document.querySelectorAll('.cert-card').forEach(card => {
  card.setAttribute('tabindex', '0');
  card.setAttribute('role', 'button');
  card.setAttribute('aria-haspopup', 'dialog');

  const openCertModal = () => {
    certModalTrigger = card;
    const image = card.querySelector('img');
    const name = card.dataset.name || card.querySelector('.cert-card-title').textContent;
    const description = card.dataset.description || card.querySelector('.cert-card-subtitle').textContent;
    certModalImage.src = image.src;
    certModalImage.alt = name;
    certModalName.textContent = name;
    certModalDescription.textContent = description;
    certModalCertName.textContent = card.dataset.name || name;
    certModalSource.textContent = card.dataset.source || 'Online course';
    certModalYear.textContent = card.dataset.year || '2026';
    certModal.showModal();
    document.body.style.overflow = 'hidden';
    certModalClose.focus();
  };

  card.addEventListener('click', openCertModal);
  card.addEventListener('keydown', event => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      openCertModal();
    }
  });
});

const closeCertModal = () => {
  certModal.close();
  document.body.style.overflow = '';
  if (certModalTrigger) certModalTrigger.focus();
};

certModalClose.addEventListener('click', closeCertModal);
certModal.addEventListener('click', (event) => {
  if (event.target === certModal) closeCertModal();
});
certModal.addEventListener('close', () => {
  document.body.style.overflow = '';
  if (certModalTrigger) certModalTrigger.focus();
});

const contactForm = document.getElementById('contactForm');
const contactSubmit = document.getElementById('contactSubmit');
const contactSubmitText = document.getElementById('contactSubmitText');
const contactStatus = document.getElementById('contactStatus');
const contactFields = {
  name: {
    input: document.getElementById('contactName'),
    error: document.getElementById('contactNameError'),
    validate: value => value.trim().length < 2 ? 'Please enter at least 2 characters.' : ''
  },
  email: {
    input: document.getElementById('contactEmail'),
    error: document.getElementById('contactEmailError'),
    validate: value => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/i.test(value.trim()) ? '' : 'Please enter a valid email address.'
  },
  message: {
    input: document.getElementById('contactMessage'),
    error: document.getElementById('contactMessageError'),
    validate: value => value.trim().length < 10 ? 'Please enter at least 10 characters.' : ''
  }
};

function validateContactField(field) {
  const message = field.validate(field.input.value);
  field.input.setAttribute('aria-invalid', message ? 'true' : 'false');
  field.error.textContent = message;
  return !message;
}

Object.values(contactFields).forEach(field => {
  field.input.addEventListener('blur', () => validateContactField(field));
  field.input.addEventListener('input', () => {
    if (field.input.getAttribute('aria-invalid') === 'true') validateContactField(field);
  });
});

contactForm.addEventListener('submit', async event => {
  event.preventDefault();
  contactStatus.className = 'form-status';
  contactStatus.textContent = '';

  const fieldsValid = Object.values(contactFields).map(validateContactField).every(Boolean);
  if (!fieldsValid) {
    const firstInvalid = Object.values(contactFields).find(field => field.input.getAttribute('aria-invalid') === 'true');
    if (firstInvalid) firstInvalid.input.focus();
    return;
  }

  contactSubmit.disabled = true;
  contactSubmit.setAttribute('aria-busy', 'true');
  contactSubmitText.textContent = 'Sending';
  contactSubmitText.insertAdjacentHTML('beforebegin', '<span class="submit-spinner" aria-hidden="true"></span>');

  const payload = {
    name: contactFields.name.input.value,
    email: contactFields.email.input.value,
    message: contactFields.message.input.value
  };
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 50000);

  try {
    const hostname = window.location.hostname;
    const isLocalhost = ['localhost', '127.0.0.1', '::1', '[::1]'].includes(hostname);
    const isPrivate = isLocalhost ||
      /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.)/.test(hostname) ||
      hostname.endsWith('.local');
    const backendUrl = `http://${hostname}:3001/api/contact`;
    const endpoints = window.CONTACT_API_URL
      ? [window.CONTACT_API_URL]
      : isLocalhost
        ? [backendUrl, '/api/contact']
        : isPrivate
          ? ['/api/contact', backendUrl]
          : ['/api/contact'];

    const uniqueEndpoints = [...new Set(endpoints)];
    let response = null;
    for (let i = 0; i < uniqueEndpoints.length; i++) {
      const endpoint = uniqueEndpoints[i];
      const hasFallback = i < uniqueEndpoints.length - 1;
      let attempt;
      try {
        attempt = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
          signal: controller.signal
        });
      } catch (networkError) {
        if (networkError.name === 'AbortError') {
          throw new Error('The request timed out. Please try again in a moment.');
        }
        continue;
      }
      // A plain static server has no API route, so fall through to the backend.
      // A 5xx from the first API (e.g. a transient SMTP failure) is also worth
      // retrying against the other endpoint.
      const contentType = attempt.headers.get('content-type') || '';
      const retryable = attempt.status >= 500 || [404, 405, 501].includes(attempt.status) || !contentType.includes('application/json');
      if (hasFallback && retryable) {
        continue;
      }
      response = attempt;
      break;
    }

    const contentType = response ? (response.headers.get('content-type') || '') : '';
    if (!response || !contentType.includes('application/json')) {
      throw new Error(
        window.location.protocol === 'file:'
          ? 'This form needs the site to be served over HTTP with the contact backend running.'
          : `Cannot reach the contact server. Start the backend with "npm run backend" (or use "npm run dev"), then try again. Tried: ${uniqueEndpoints.join(', ')}.`
      );
    }

    const result = await response.json().catch(() => ({ message: 'Unable to process the server response.' }));

    if (!response.ok) throw new Error(result.message || 'Your message could not be sent.');

    contactStatus.className = 'form-status success';
    contactStatus.textContent = result.message || 'Message sent successfully!';
    contactForm.reset();
    Object.values(contactFields).forEach(field => {
      field.input.setAttribute('aria-invalid', 'false');
      field.error.textContent = '';
    });
  } catch (error) {
    contactStatus.className = 'form-status error';
    contactStatus.textContent = error.message || 'Something went wrong. Please try again.';
  } finally {
    clearTimeout(timeout);
    contactSubmit.disabled = false;
    contactSubmit.removeAttribute('aria-busy');
    contactSubmitText.textContent = 'Send Message';
    contactSubmit.querySelector('.submit-spinner')?.remove();
  }
});

const phrases = ['Available for Internship', 'Passionate about Internship', 'Open for Client Projects', 'MERN Stack Developer', 'React.js Builder', 'MongoDB Developer', 'LeetCode Grinder'];
let pi = 0, ci = 0, deleting = false;
const tagEl = document.getElementById('heroTag');
function type() {
  const current = phrases[pi];
  if (!deleting) {
    tagEl.innerHTML = '<span class="dot"></span>' + current.slice(0, ci++);
    if (ci > current.length) { deleting = true; setTimeout(type, 1800); return; }
  } else {
    tagEl.innerHTML = '<span class="dot"></span>' + current.slice(0, ci--);
    if (ci < 1) { deleting = false; pi = (pi + 1) % phrases.length; }
  }
  setTimeout(type, deleting ? 60 : 100);
}
setTimeout(type, 1000);

const sections = document.querySelectorAll('section[id]');
const navLinks = document.querySelectorAll('.nav-links a');
window.addEventListener('scroll', () => {
  let current = '';
  sections.forEach(s => { if (window.scrollY >= s.offsetTop - 200) current = s.id; });
  navLinks.forEach(a => { a.style.color = a.getAttribute('href') === '#' + current ? 'var(--text)' : ''; });
});