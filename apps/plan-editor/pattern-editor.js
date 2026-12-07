const patternLabels = { rowByRow: 'Row sweep', colByCol: 'Column sweep', ripple: 'Ripple' };
const sweepFields = [
  ['stepMs', 'Time between starts (ms)', 1],
  ['onMs', 'Light on for (ms)', 1],
];

export function createStepEditor({ pattern, offsetMs, params }, layout) {
  const fieldset = document.createElement('fieldset');
  fieldset.dataset.pattern = pattern;
  const legend = document.createElement('legend');
  legend.textContent = patternLabels[pattern];
  fieldset.append(legend);

  function field(key, labelText, value, choicesOrMin, increment = 1) {
    const label = document.createElement('label');
    label.textContent = labelText;
    const input = document.createElement(Array.isArray(choicesOrMin) ? 'select' : 'input');
    input.dataset.field = key;
    input.required = true;
    if (input.tagName === 'SELECT') {
      for (const choice of choicesOrMin) input.add(new Option(choice, choice));
    } else {
      input.type = 'number';
      input.min = choicesOrMin;
      input.step = increment;
    }
    input.value = value;
    label.append(input);
    fieldset.append(label);
  }

  field('offsetMs', 'Start offset (ms)', offsetMs, 0);
  if (pattern === 'ripple') {
    field('originSection', 'Origin section', params.originSection, Object.keys(layout));
    field('originRow', 'Origin row (zero based)', params.originRow, 0);
    field('originCol', 'Origin column (zero based)', params.originCol, 0);
    field('speed', 'Speed (cells per ms)', params.speed, 0, 'any');
    field('ringWidth', 'Ring width (cells)', params.ringWidth, 0, 'any');
    field('durationMs', 'Duration (ms)', params.durationMs, 1);
  } else {
    field('direction', 'Direction', params.direction, pattern === 'rowByRow' ? ['down', 'up'] : ['right', 'left']);
    for (const [key, label, minimum] of sweepFields) field(key, label, params[key], minimum);
  }

  const actions = document.createElement('div');
  actions.className = 'actions';
  for (const [action, text] of [['up', 'Move up'], ['down', 'Move down'], ['remove', 'Remove']]) {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.action = action;
    button.textContent = text;
    actions.append(button);
  }
  fieldset.append(actions);
  return fieldset;
}

export function readStepEditors(container) {
  return Array.from(container.children, fieldset => {
    const fields = Array.from(fieldset.querySelectorAll('[data-field]'), input => [
      input.dataset.field, input.type === 'number' ? input.valueAsNumber : input.value,
    ]);
    const { offsetMs, ...params } = Object.fromEntries(fields);
    for (const key of ['speed', 'ringWidth']) {
      if (key in params && !(params[key] > 0)) throw new Error('Ripple speed and ring width must be positive.');
    }
    return { pattern: fieldset.dataset.pattern, offsetMs, params };
  });
}
