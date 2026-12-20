const page = figma.currentPage;
const rgb = (hex) => ({ r: parseInt(hex.slice(1,3),16)/255, g: parseInt(hex.slice(3,5),16)/255, b: parseInt(hex.slice(5,7),16)/255 });
const fill = (hex) => [{ type:'SOLID', color:rgb(hex) }];
await figma.loadFontAsync({ family:'Arial', style:'Regular' });
let increased = 0;
for (const node of page.findAll(n => n.type === 'TEXT' && n.fontSize < 12 && n.fontName?.family === 'Arial')) {
  node.fontSize = 12;
  increased++;
}
for (const node of page.findAll(n => n.type === 'TEXT' && (n.name === 'Button label' || n.name === 'Continue'))) {
  const parent = node.parent;
  if (parent?.name === 'State=Disabled' || parent?.name === 'Button / State=Disabled') node.fills = fill('#0F2F23');
}
const importFrame = page.findOne(n => n.name === '09 · Import / Review candidates');
const futureItem = importFrame?.findOne(n => n.type === 'TEXT' && n.characters?.includes('10 Dec · matches planned payment'));
if (futureItem) { futureItem.fontName = { family:'Arial', style:'Regular' }; futureItem.characters = '5 Dec · matches planned payment'; futureItem.name = futureItem.characters; }
return { increased, correctedImportDate: !!futureItem };
