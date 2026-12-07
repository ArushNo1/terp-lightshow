import { createShowPlan } from './plan.js';
import { createStepEditor, readStepEditors } from './pattern-editor.js';

const form = document.querySelector('#schedule');
const status = document.querySelector('#status');
const preview = document.querySelector('#preview');
const steps = document.querySelector('#steps');
const picker = document.querySelector('#pattern');
const addButton = document.querySelector('#add-step');
const downloadButton = form.querySelector('button[type="submit"]');

function startEditor({ steps: defaults, layout }) {
  function planJson() {
    if (!form.checkValidity()) throw new Error('Complete the schedule and pattern fields to preview the plan.');
    const plan = createShowPlan(Object.fromEntries(new FormData(form)), { steps: readStepEditors(steps), layout });
    return { plan, json: JSON.stringify(plan, null, 2) + '\n' };
  }

  function refresh() {
    for (const step of steps.children) {
      step.querySelector('[data-action="up"]').disabled = !step.previousElementSibling;
      step.querySelector('[data-action="down"]').disabled = !step.nextElementSibling;
    }
    try {
      preview.textContent = planJson().json;
      downloadButton.disabled = false;
    } catch (error) {
      preview.textContent = error.message;
      downloadButton.disabled = true;
    }
  }

  function addStep(pattern) {
    steps.append(createStepEditor(defaults.find(step => step.pattern === pattern), layout));
    refresh();
  }

  addButton.disabled = false;
  addButton.addEventListener('click', () => {
    addStep(picker.value);
    steps.lastElementChild.querySelector('input').focus();
  });
  addStep('rowByRow');
  form.addEventListener('input', refresh);

  steps.addEventListener('click', event => {
    const button = event.target.closest('[data-action]');
    if (!button) return;
    const step = button.closest('fieldset');
    switch (button.dataset.action) {
      case 'up':
        step.previousElementSibling.before(step);
        button.focus();
        break;
      case 'down':
        step.nextElementSibling.after(step);
        button.focus();
        break;
      case 'remove':
        step.remove();
        addButton.focus();
        break;
    }
    refresh();
  });

  form.addEventListener('submit', event => {
    event.preventDefault();
    try {
      const { plan, json } = planJson();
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
}

try {
  const response = await fetch('../../shows/plans/example.plan.json');
  if (!response.ok) throw new Error('Pattern defaults are unavailable.');
  startEditor(await response.json());
} catch {
  status.textContent = 'Could not load pattern defaults. Reload the page to try again.';
}
