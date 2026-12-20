// Continue the editable Cashflow EJS .fig file in OpenPencil.
// Run: openpencil eval "docs/design/Cashflow EJS overhaul.fig" --page-id "48:2" --stdin --write
const page = figma.currentPage;
const rgb = (hex) => ({ r: parseInt(hex.slice(1, 3), 16) / 255, g: parseInt(hex.slice(3, 5), 16) / 255, b: parseInt(hex.slice(5, 7), 16) / 255 });
const paint = (hex) => [{ type: 'SOLID', color: rgb(hex) }];
await figma.loadFontAsync({ family: 'Arial', style: 'Regular' });
await figma.loadFontAsync({ family: 'Arial', style: 'Bold' });

function frame(name, x, y, bg = '#FAF6EA') {
  const f = figma.createFrame();
  f.name = name; f.x = x; f.y = y; f.resize(390, 844); f.fills = paint(bg);
  page.appendChild(f); return f;
}
function box(parent, name, x, y, w, h, color, radius = 0) {
  const n = figma.createRectangle(); n.name = name; n.x = x; n.y = y;
  n.resize(w, h); n.fills = paint(color); n.cornerRadius = radius;
  parent.appendChild(n); return n;
}
function text(parent, value, x, y, w, size = 16, color = '#0F2F23', bold = false) {
  const n = figma.createText(); n.name = value; n.fontName = { family: 'Arial', style: bold ? 'Bold' : 'Regular' };
  n.fontSize = size; n.characters = value; n.textAutoResize = 'HEIGHT'; n.resize(w, Math.max(size * 1.4, 22));
  n.fills = paint(color); n.x = x; n.y = y; parent.appendChild(n); return n;
}
function chrome(f, title, sub, dark = false) {
  const ink = dark ? '#F6F3E8' : '#0F2F23', muted = dark ? '#B8C9BA' : '#52645A';
  text(f, '9:41', 24, 14, 60, 14, ink, true);
  text(f, '●●● ▰', 300, 14, 70, 13, ink);
  text(f, title, 24, 63, 340, 28, ink, true);
  if (sub) text(f, sub, 24, 105, 340, 14, muted);
}
function action(f, label, y, dark = false) {
  box(f, label + ' action', 24, y, 342, 52, dark ? '#B88F42' : '#0F2F23', 12);
  text(f, label, 44, y + 14, 302, 16, dark ? '#0F2F23' : '#FFFFFF', true);
}
function tabBar(f, active, dark = false) {
  const bg = dark ? '#102D23' : '#FFFFFF', fg = dark ? '#F6F3E8' : '#0F2F23', idle = dark ? '#B8C9BA' : '#52645A';
  box(f, 'Bottom navigation', 0, 748, 390, 96, bg);
  box(f, 'Bottom navigation divider', 0, 748, 390, 1, dark ? '#355045' : '#D9D7C8');
  const tabs = [['⌂', 'Today'], ['▣', 'Accounts'], ['◷', 'Upcoming'], ['≡', 'Activity'], ['◯', 'Profile']];
  tabs.forEach(([icon, label], i) => { const x = 22 + i * 77; text(f, icon, x + 12, 769, 39, 24, active === i ? fg : idle); if (active === i) text(f, label, x, 805, 70, 11, fg, true); });
}

let f = frame('19 · First use / No accounts', 0, 3600);
chrome(f, 'Today', 'Your money starts here');
box(f, 'Opening balance icon', 24, 166, 54, 54, '#D9E6D3', 18);
text(f, '+', 41, 169, 27, 36, '#0F2F23', true);
text(f, 'Add your first account', 24, 263, 338, 25, '#0F2F23', true);
text(f, 'Start with the amount you have now in cash, MoMo, a bank, or Susu. You can add more accounts later.', 24, 308, 336, 16, '#52645A');
action(f, 'Add an account', 615); tabBar(f, 0);

f = frame('20 · Activity / Empty', 450, 3600);
chrome(f, 'Activity', 'Confirmed money movements');
box(f, 'Empty activity symbol', 24, 187, 56, 56, '#DCE9ED', 17);
text(f, '≡', 42, 198, 27, 28, '#385F70', true);
text(f, 'Nothing recorded yet', 24, 292, 340, 24, '#0F2F23', true);
text(f, 'Expenses and income appear here after you record or approve them.', 24, 334, 338, 16, '#52645A');
action(f, 'Record your first transaction', 609); tabBar(f, 3);

f = frame('21 · Today / Offline', 900, 3600);
chrome(f, 'Today', 'Your last synced view');
box(f, 'Offline banner', 24, 148, 342, 82, '#FBE8C0', 12);
text(f, 'Offline', 41, 162, 280, 15, '#815907', true);
text(f, 'Showing balances saved on this phone. New changes will sync when you reconnect.', 41, 187, 310, 12, '#815907');
text(f, 'AVAILABLE TO SPEND · LAST SYNCED', 24, 282, 320, 12, '#52645A', true);
text(f, 'GH₵ 2,840', 24, 311, 330, 40, '#0F2F23', true);
text(f, 'Last synced today at 9:26', 24, 370, 320, 13, '#52645A');
action(f, 'Retry sync', 620); tabBar(f, 0);

f = frame('22 · Import / Reading file', 1350, 3600);
chrome(f, 'Reading statement', 'GCB Bank · December.pdf');
box(f, 'Progress track', 24, 260, 342, 8, '#EDE5D2', 4);
box(f, 'Progress filled', 24, 260, 210, 8, '#3E7D5C', 4);
text(f, 'Finding transactions', 24, 308, 330, 22, '#0F2F23', true);
text(f, 'We will show every detected item for review before anything changes your balance.', 24, 347, 333, 15, '#52645A');
text(f, 'You can safely leave this screen.', 24, 436, 330, 13, '#52645A');

f = frame('23 · Import / File problem', 1800, 3600);
chrome(f, 'Could not read file', 'GCB Bank · Statement.pdf');
box(f, 'Error notice', 24, 163, 342, 129, '#F7D8CE', 12);
text(f, 'This statement needs a clearer copy', 41, 179, 305, 17, '#8C3C2B', true);
text(f, 'Try a text-based PDF or a CSV export from your bank. Your account balance has not changed.', 41, 215, 306, 13, '#8C3C2B');
action(f, 'Choose another file', 610);
text(f, 'Enter transactions manually', 89, 685, 240, 14, '#7E5F24', true);

f = frame('24 · Add expense / Validation', 2250, 3600);
chrome(f, 'Add expense', 'Fix the fields below');
text(f, 'AMOUNT', 24, 161, 250, 12, '#52645A', true);
box(f, 'Amount error field', 24, 188, 342, 65, '#FFFFFF', 12);
text(f, 'GH₵ 0.00', 41, 206, 290, 26, '#0F2F23', true);
text(f, 'Enter an amount greater than zero.', 24, 265, 335, 13, '#8C3C2B');
text(f, 'FROM ACCOUNT', 24, 321, 250, 12, '#52645A', true);
box(f, 'Missing account', 24, 346, 342, 54, '#FFFFFF', 12);
text(f, 'Choose an account', 41, 361, 300, 16, '#52645A');
text(f, 'Select where the money was spent.', 24, 414, 335, 13, '#8C3C2B');
action(f, 'Save expense', 663);

f = frame('25 · Expense / Saved confirmation', 2700, 3600);
chrome(f, 'Expense recorded', 'Your balance is up to date');
box(f, 'Success mark', 24, 179, 70, 70, '#D9E6D3', 35);
text(f, '✓', 44, 189, 40, 40, '#2D7452', true);
text(f, 'Groceries', 24, 297, 340, 25, '#0F2F23', true);
text(f, '−GH₵ 85', 24, 334, 340, 35, '#A44834', true);
text(f, 'Paid from MTN MoMo · Food & groceries', 24, 390, 338, 14, '#52645A');
box(f, 'Rule', 24, 450, 342, 1, '#D9D7C8');
text(f, 'MTN MoMo is now GH₵ 1,115', 24, 479, 337, 16, '#0F2F23', true);
action(f, 'Done', 661);

f = frame('26 · Accounts / Negative balance', 0, 4600);
chrome(f, 'Accounts', 'A balance needs attention');
text(f, 'ALL ACCOUNTS', 24, 153, 270, 12, '#52645A', true);
text(f, 'GH₵ 2,850', 24, 179, 336, 32, '#0F2F23', true);
box(f, 'Negative account highlight', 24, 267, 342, 95, '#F7D8CE', 12);
text(f, 'Cash', 41, 282, 200, 16, '#0F2F23', true);
text(f, '−GH₵ 45', 254, 282, 100, 16, '#8C3C2B', true);
text(f, 'Review missed spending or reconcile this account.', 41, 315, 310, 12, '#8C3C2B');
text(f, 'MTN MoMo', 24, 405, 220, 16, '#0F2F23', true);
text(f, 'GH₵ 1,200', 255, 405, 110, 16, '#0F2F23', true);
text(f, 'GCB Bank', 24, 472, 220, 16, '#0F2F23', true);
text(f, 'GH₵ 1,195', 255, 472, 110, 16, '#0F2F23', true);
action(f, 'Review cash balance', 641); tabBar(f, 1);

f = frame('27 · Accounts / Long name and large value', 450, 4600);
chrome(f, 'Accounts', 'An example with larger values');
text(f, 'ALL ACCOUNTS', 24, 153, 270, 12, '#52645A', true);
text(f, 'GH₵ 12,485,900', 24, 179, 342, 31, '#0F2F23', true);
box(f, 'Rule', 24, 258, 342, 1, '#D9D7C8');
text(f, 'Ghana Commercial Bank', 24, 288, 330, 16, '#0F2F23', true);
text(f, 'University fees and household reserve account', 24, 318, 320, 13, '#52645A');
text(f, 'GH₵ 11,800,250', 24, 367, 340, 18, '#0F2F23', true);
box(f, 'Rule', 24, 411, 342, 1, '#D9D7C8');
text(f, 'MTN MoMo', 24, 438, 240, 16, '#0F2F23', true);
text(f, 'GH₵ 685,650', 24, 470, 340, 18, '#0F2F23', true);
tabBar(f, 1);

f = frame('28 · Today / Dark appearance', 900, 4600, '#081C16');
chrome(f, 'Today', 'Sunday, 6 December', true);
box(f, 'Dark balance panel', 20, 148, 350, 213, '#102D23', 20);
text(f, 'AVAILABLE TO SPEND · THIS MONTH', 40, 171, 300, 11, '#B8C9BA', true);
text(f, 'GH₵ 2,840', 40, 203, 300, 39, '#F6F3E8', true);
box(f, 'Dark divider', 40, 264, 310, 1, '#355045');
text(f, 'TOTAL', 40, 283, 90, 11, '#B8C9BA', true);
text(f, 'GH₵ 4,100', 40, 303, 140, 18, '#F6F3E8', true);
text(f, 'RESERVED', 213, 283, 120, 11, '#B8C9BA', true);
text(f, 'GH₵ 1,260', 213, 303, 140, 18, '#E2BB6C', true);
text(f, 'Includes all 4 accounts, including Susu', 24, 379, 340, 12, '#B8C9BA');
text(f, 'Record money', 24, 427, 290, 19, '#F6F3E8', true);
box(f, 'Expense action', 24, 464, 105, 75, '#382B25', 15);
text(f, '↗  Expense', 35, 483, 90, 14, '#F0A08C', true);
box(f, 'Income action', 142, 464, 105, 75, '#193D2D', 15);
text(f, '↙  Income', 153, 483, 90, 14, '#7BCDA3', true);
box(f, 'Transfer action', 260, 464, 105, 75, '#173540', 15);
text(f, '⇄  Transfer', 268, 483, 90, 14, '#9BC5D1', true);
tabBar(f, 0, true);

return { created: 10, page: page.name, frames: page.children.filter(n => /^\d\d ·/.test(n.name)).length };
