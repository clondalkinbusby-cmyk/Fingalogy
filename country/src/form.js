// Sends the fault report as JSON to the address in sites.config.js.
// Without that address, it opens the visitor's email app with the report filled in.
const mailLink = (to, d, site) => {
  const body = [`Name: ${d.name}`, `Phone or email: ${d.contact}`, `Site address: ${d.site}`, '', 'What happened:', d.fault].join('\r\n');
  return `mailto:${to}?subject=${encodeURIComponent(`Fault report from the ${site === 'uk' ? 'UK' : 'Irish'} website`)}&body=${encodeURIComponent(body)}`;
};

export function initForm() {
  const form = document.querySelector('form'), status = form.querySelector('[role=status]'), button = form.querySelector('button');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const { endpoint, mailbox } = form.dataset;
    if (!endpoint) {
      location.href = mailLink(mailbox, Object.fromEntries(new FormData(form)), document.documentElement.dataset.site);
      status.textContent = `Your email app should open with this report. Press send there to finish. If it does not open, write to ${mailbox}.`;
      return;
    }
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
