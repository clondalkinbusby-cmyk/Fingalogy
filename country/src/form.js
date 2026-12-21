// Sends the fault report as JSON to the address in sites.config.js.
export function initForm() {
  const form = document.querySelector('form'), status = form.querySelector('[role=status]'), button = form.querySelector('button');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const { endpoint } = form.dataset;
    if (!endpoint) { status.textContent = 'This form does not accept reports yet. Nothing was sent.'; return; }
    button.disabled = true;
    status.textContent = 'Sending your report.';
    try {
      const body = JSON.stringify({ website: document.documentElement.dataset.site, ...Object.fromEntries(new FormData(form)) });
      const reply = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body });
      if (!reply.ok) throw new Error(`Status ${reply.status}`);
      form.reset();
      status.textContent = 'We have received your report.';
    } catch {
      status.textContent = 'Your report was not sent. Your text is still here, so please try again.';
    }
    button.disabled = false;
  });
}
