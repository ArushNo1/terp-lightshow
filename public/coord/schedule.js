import { createShowPlan } from './plan.js';

const form = document.querySelector('#schedule');
const status = document.querySelector('#status');

form.addEventListener('submit', event => {
  event.preventDefault();
  try {
    const plan = createShowPlan(Object.fromEntries(new FormData(form)));
    const json = JSON.stringify(plan, null, 2) + '\n';
    const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `${plan.showId}.plan.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    status.textContent = `Downloaded ${link.download}.`;
  } catch (error) {
    status.textContent = error.message;
  }
});
