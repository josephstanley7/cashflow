const page = figma.currentPage;
const buttonSet = figma.getNodeById('935766056:1');
const main = buttonSet?.defaultVariant || buttonSet?.children?.[0];
if (!main) throw new Error('Button component is missing');
const links = [
  ['19 · First use / No accounts', 'Add an account'],
  ['20 · Activity / Empty', 'Record your first transaction'],
  ['21 · Today / Offline', 'Retry sync'],
  ['23 · Import / File problem', 'Choose another file'],
  ['24 · Add expense / Validation', 'Save expense'],
  ['25 · Expense / Saved confirmation', 'Done'],
  ['26 · Accounts / Negative balance', 'Review cash balance'],
];
const results = [];
for (const [frameName, label] of links) {
  const frame = page.findOne(n => n.name === frameName);
  if (!frame) throw new Error('Missing frame ' + frameName);
  const background = frame.findOne(n => n.name === label + ' action');
  const labelText = frame.findOne(n => n.type === 'TEXT' && n.name === label);
  if (!background || !labelText) throw new Error('Missing original action ' + label);
  const instance = main.createInstance();
  instance.name = 'Primary action / ' + label;
  instance.x = background.x; instance.y = background.y;
  const instanceLabel = instance.findOne(n => n.type === 'TEXT' && n.name === 'Button label');
  if (!instanceLabel) throw new Error('Button label missing in instance');
  instanceLabel.characters = label;
  frame.appendChild(instance);
  background.remove(); labelText.remove();
  results.push({ frame: frameName, instance: instance.id });
}
return results;
