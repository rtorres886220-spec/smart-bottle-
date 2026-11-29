// Waitlist form. With WAITLIST_ENDPOINT set at build time: POST JSON { email, source: 'launch_page' }.
// Without it: the address is kept in this browser (localStorage) and the visitor sees the confirmation.
// The build prints a warning when no endpoint is set, because those addresses never reach the owner.
const ENDPOINT: string = (import.meta.env.WAITLIST_ENDPOINT as string | undefined) || '';
const OK = 'You’re on the early-access list.';
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function initForm() {
  const form = document.getElementById('reserve-form') as HTMLFormElement | null;
  if (!form) return;
  const input = form.querySelector('input[type=email]') as HTMLInputElement;
  const button = form.querySelector('button') as HTMLButtonElement;
  const msg = form.querySelector('.form-msg') as HTMLElement;
  const wrap = form.closest('.reserve') as HTMLElement;
  const say = (text: string, kind: 'ok' | 'err' | '') => { msg.textContent = text; msg.className = 'form-msg' + (kind ? ' ' + kind : ''); };

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = input.value.trim();
    if (!EMAIL.test(email)) { say('Enter a valid email address.', 'err'); input.focus(); return; }
    button.disabled = true; say('', '');
    try {
      if (ENDPOINT) {
        const res = await fetch(ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify({ email, source: 'launch_page' }) });
        if (!res.ok) throw new Error(String(res.status));
      } else {
        try {
          const list = JSON.parse(localStorage.getItem('waitlist') || '[]') as { email: string; at: string }[];
          if (!list.some((r) => r.email === email)) list.push({ email, at: new Date().toISOString() });
          localStorage.setItem('waitlist', JSON.stringify(list));
        } catch { /* storage blocked: the confirmation still shows */ }
      }
      wrap.classList.add('done'); say(OK, 'ok');
    } catch {
      say('Couldn’t reserve right now. Try again in a moment.', 'err');
    } finally { button.disabled = false; }
  });
}
