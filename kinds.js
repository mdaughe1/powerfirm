'use strict';
// The seven client apps. Each is a starter version: lists of records each client keeps (kept apart by client),
// with an overview. Field types: text, longtext, email, phone, number, money, date, select, bool,
// ref (another list in the same app), person (someone who can use this app; defaults can be 'me' or 'today').

const today = () => new Date().toISOString().slice(0, 10);
const addDays = (d, n) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
const monday = () => { const d = new Date(); const n = (d.getUTCDay() + 6) % 7; return addDays(today(), -n); };
const usd = (n) => `$${(Math.round((Number(n) || 0) * 100) / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const hrs = (n) => `${(Math.round((Number(n) || 0) * 100) / 100).toLocaleString('en-US')} h`;
const countBy = (rows, key, order) => {
  const m = new Map((order || []).map((k) => [k, 0]));
  for (const r of rows) { const k = r.data[key] || '(none)'; m.set(k, (m.get(k) || 0) + 1); }
  return [...m.entries()];
};
const sum = (rows, f) => rows.reduce((t, r) => t + (Number(f(r)) || 0), 0);

const KINDS = {
  books: {
    name: 'Power Books', tagline: 'Bookkeeping: accounts, transactions and balances.',
    entities: [
      { key: 'transactions', label: 'Transactions', one: 'transaction', fields: [
        { key: 'date', label: 'Date', type: 'date', required: true, default: 'today', list: true },
        { key: 'description', label: 'Description', type: 'text', required: true, list: true },
        { key: 'account', label: 'Account', type: 'ref', ref: 'accounts', required: true, list: true },
        { key: 'amount', label: 'Amount (+ money in or increase, − money out or decrease)', short: 'Amount', type: 'money', required: true, list: true },
        { key: 'reference', label: 'Reference (check no., invoice)', short: 'Reference', type: 'text', list: true },
        { key: 'cleared', label: 'Cleared the bank', short: 'Cleared', type: 'bool', list: true },
        { key: 'notes', label: 'Notes', type: 'longtext' },
      ] },
      { key: 'accounts', label: 'Chart of accounts', one: 'account', fields: [
        { key: 'number', label: 'Number', type: 'text', list: true, max: 20 },
        { key: 'name', label: 'Name', type: 'text', required: true, list: true },
        { key: 'type', label: 'Type', type: 'select', options: ['Asset', 'Liability', 'Equity', 'Income', 'Expense'], required: true, default: 'Expense', list: true },
        { key: 'notes', label: 'Notes', type: 'longtext' },
      ] },
    ],
    summary({ accounts, transactions }) {
      const year = today().slice(0, 4);
      const byId = new Map(accounts.map((a) => [a.id, a]));
      const bal = new Map(accounts.map((a) => [a.id, 0]));
      for (const t of transactions) if (bal.has(t.data.account)) bal.set(t.data.account, bal.get(t.data.account) + (Number(t.data.amount) || 0));
      const ytd = (type) => sum(transactions.filter((t) => String(t.data.date).startsWith(year) && byId.get(t.data.account) && byId.get(t.data.account).data.type === type), (t) => t.data.amount);
      const income = ytd('Income'); const expense = ytd('Expense');
      return {
        cards: [{ label: `Income ${year}`, value: usd(income) }, { label: `Expenses ${year}`, value: usd(Math.abs(expense)) }, { label: `Net ${year}`, value: usd(income + expense) },
          { label: 'Not cleared', value: String(transactions.filter((t) => !t.data.cleared).length) }],
        tables: [{ title: 'Balances by account', cols: ['Account', 'Type', 'Balance'], num: [2],
          rows: accounts.slice().sort((a, b) => String(a.data.number || a.data.name).localeCompare(String(b.data.number || b.data.name)))
            .map((a) => [`${a.data.number ? `${a.data.number} ` : ''}${a.data.name}`, a.data.type, usd(bal.get(a.id))]) }],
        empty: accounts.length ? '' : 'Start with Chart of accounts: add your bank accounts, income and expense accounts. Then record transactions.',
      };
    },
  },
  tax: {
    name: 'Power Tax', tagline: 'Tax returns: who is preparing what, status and due dates.',
    entities: [
      { key: 'returns', label: 'Returns', one: 'return', fields: [
        { key: 'client', label: 'Client (taxpayer)', short: 'Client', type: 'text', required: true, list: true },
        { key: 'taxYear', label: 'Tax year', type: 'number', min: 2000, max: 2100, step: 1, required: true, default: 'lastYear', list: true },
        { key: 'returnType', label: 'Return type', short: 'Type', type: 'select', options: ['1040', '1065', '1120', '1120-S', '990', '1041', '706', '709', 'State only', 'Other'], required: true, default: '1040', list: true },
        { key: 'status', label: 'Status', type: 'select', options: ['Not started', 'Waiting on client', 'In progress', 'In review', 'Ready to file', 'Filed', 'Accepted', 'Rejected'], default: 'Not started', list: true },
        { key: 'preparer', label: 'Preparer', type: 'person', default: 'me', list: true },
        { key: 'reviewer', label: 'Reviewer', type: 'person' },
        { key: 'dueDate', label: 'Due date', short: 'Due', type: 'date', list: true },
        { key: 'extended', label: 'Extended', type: 'bool', list: true },
        { key: 'notes', label: 'Notes', type: 'longtext' },
      ] },
    ],
    summary({ returns }) {
      const open = returns.filter((r) => !['Filed', 'Accepted'].includes(r.data.status));
      const soon = open.filter((r) => r.data.dueDate && r.data.dueDate <= addDays(today(), 30)).sort((a, b) => String(a.data.dueDate).localeCompare(String(b.data.dueDate)));
      return {
        cards: [{ label: 'Open returns', value: String(open.length) }, { label: 'Due in 30 days', value: String(soon.length) },
          { label: 'Filed or accepted', value: String(returns.length - open.length) }, { label: 'Rejected', value: String(returns.filter((r) => r.data.status === 'Rejected').length) }],
        tables: [
          { title: 'Due soon (not filed)', cols: ['Due', 'Client', 'Type', 'Year', 'Status'], rows: soon.slice(0, 25).map((r) => [r.data.dueDate, r.data.client, r.data.returnType, r.data.taxYear, r.data.status]) },
          { title: 'By status', cols: ['Status', 'Returns'], num: [1], rows: countBy(returns, 'status', KINDS.tax.entities[0].fields[3].options).map(([k, n]) => [k, n]) },
        ],
        empty: returns.length ? '' : 'Add a return for each client and tax year, then move it through the statuses.',
      };
    },
  },
  time: {
    name: 'Power Time', tagline: 'Time tracking: hours by person, client and project.',
    entities: [
      { key: 'entries', label: 'Time entries', one: 'time entry', fields: [
        { key: 'date', label: 'Date', type: 'date', required: true, default: 'today', list: true },
        { key: 'person', label: 'Person', type: 'person', required: true, default: 'me', list: true, own: true },
        { key: 'client', label: 'Client', type: 'text', required: true, list: true },
        { key: 'project', label: 'Project or engagement', short: 'Project', type: 'text', list: true },
        { key: 'hours', label: 'Hours', type: 'number', min: 0, max: 24, step: 0.05, required: true, list: true },
        { key: 'billable', label: 'Billable', type: 'bool', default: true, list: true },
        { key: 'rate', label: 'Hourly rate', short: 'Rate', type: 'money', list: true },
        { key: 'notes', label: 'What was done', type: 'longtext' },
      ] },
    ],
    summary({ entries }, me) {
      const wk = monday(); const month = today().slice(0, 7);
      const thisWeek = entries.filter((e) => e.data.date >= wk);
      const thisMonth = entries.filter((e) => String(e.data.date).startsWith(month));
      const byClient = new Map();
      for (const e of thisMonth) {
        const c = byClient.get(e.data.client) || { h: 0, b: 0, amt: 0 };
        c.h += Number(e.data.hours) || 0; if (e.data.billable) { c.b += Number(e.data.hours) || 0; c.amt += (Number(e.data.hours) || 0) * (Number(e.data.rate) || 0); }
        byClient.set(e.data.client, c);
      }
      const byPerson = new Map();
      for (const e of thisWeek) byPerson.set(e.data.person, (byPerson.get(e.data.person) || 0) + (Number(e.data.hours) || 0));
      return {
        cards: [{ label: 'My hours this week', value: hrs(sum(thisWeek.filter((e) => e.data.person === me.email), (e) => e.data.hours)) },
          { label: 'Team hours this week', value: hrs(sum(thisWeek, (e) => e.data.hours)) },
          { label: 'Billable this month', value: hrs(sum(thisMonth.filter((e) => e.data.billable), (e) => e.data.hours)) },
          { label: 'Billable value this month', value: usd(sum(thisMonth.filter((e) => e.data.billable), (e) => (Number(e.data.hours) || 0) * (Number(e.data.rate) || 0))) }],
        tables: [
          { title: 'This month by client', cols: ['Client', 'Hours', 'Billable hours', 'Billable value'], num: [1, 2, 3],
            rows: [...byClient.entries()].sort((a, b) => b[1].h - a[1].h).map(([k, v]) => [k, hrs(v.h), hrs(v.b), usd(v.amt)]) },
          { title: 'This week by person', cols: ['Person', 'Hours'], num: [1], person: [0], rows: [...byPerson.entries()].map(([k, v]) => [k, hrs(v)]) },
        ],
        empty: entries.length ? '' : 'Add a time entry for each piece of work. Weeks start on Monday.',
      };
    },
  },
  sign: {
    name: 'Power Sign', tagline: 'Electronic signatures: send a PDF, get it signed, keep the record.',
    entities: [
      { key: 'requests', label: 'Signature requests', one: 'signature request', sign: true, fields: [
        { key: 'title', label: 'Document title', short: 'Document', type: 'text', required: true, list: true },
        { key: 'signerName', label: 'Signer\'s name', short: 'Signer', type: 'text', required: true, list: true },
        { key: 'signerEmail', label: 'Signer\'s email', type: 'email', required: true, list: true },
        { key: 'message', label: 'Message to the signer', type: 'longtext' },
      ], system: [{ key: 'status', label: 'Status' }, { key: 'fileName', label: 'File' }, { key: 'signedAt', label: 'Signed' }] },
    ],
    summary({ requests }) {
      const st = (r) => (r.sys && r.sys.status) || 'Draft';
      const n = (s) => requests.filter((r) => st(r) === s).length;
      return {
        cards: [{ label: 'Drafts', value: String(n('Draft')) }, { label: 'Waiting for signature', value: String(n('Sent')) },
          { label: 'Signed', value: String(n('Signed')) }, { label: 'Declined', value: String(n('Declined')) }],
        tables: [{ title: 'Waiting for signature', cols: ['Document', 'Signer', 'Sent'],
          rows: requests.filter((r) => st(r) === 'Sent').map((r) => [r.data.title, r.data.signerName, String(r.sys.sentAt || '').slice(0, 10)]) }],
        empty: requests.length ? '' : 'Add a signature request, attach the PDF, then send it: you get a private signing link to email to the signer.',
      };
    },
  },
  manage: {
    name: 'Power Manage', tagline: 'Practice management: projects, tasks and who is doing what.',
    entities: [
      { key: 'tasks', label: 'Tasks', one: 'task', fields: [
        { key: 'title', label: 'Task', type: 'text', required: true, list: true },
        { key: 'project', label: 'Project', type: 'ref', ref: 'projects', list: true },
        { key: 'assignee', label: 'Assigned to', type: 'person', default: 'me', list: true },
        { key: 'due', label: 'Due', type: 'date', list: true },
        { key: 'status', label: 'Status', type: 'select', options: ['To do', 'In progress', 'Waiting', 'Done'], default: 'To do', list: true },
        { key: 'priority', label: 'Priority', type: 'select', options: ['Low', 'Normal', 'High'], default: 'Normal', list: true },
        { key: 'notes', label: 'Notes', type: 'longtext' },
      ] },
      { key: 'projects', label: 'Projects', one: 'project', fields: [
        { key: 'name', label: 'Project', type: 'text', required: true, list: true },
        { key: 'client', label: 'Client', type: 'text', list: true },
        { key: 'owner', label: 'Owner', type: 'person', default: 'me', list: true },
        { key: 'status', label: 'Status', type: 'select', options: ['Planned', 'Active', 'On hold', 'Done'], default: 'Active', list: true },
        { key: 'start', label: 'Start', type: 'date' },
        { key: 'due', label: 'Due', type: 'date', list: true },
        { key: 'notes', label: 'Notes', type: 'longtext' },
      ] },
    ],
    summary({ tasks, projects }, me) {
      const open = tasks.filter((t) => t.data.status !== 'Done');
      const late = open.filter((t) => t.data.due && t.data.due < today()).sort((a, b) => String(a.data.due).localeCompare(String(b.data.due)));
      const pname = new Map(projects.map((p) => [p.id, p.data.name]));
      return {
        cards: [{ label: 'My open tasks', value: String(open.filter((t) => t.data.assignee === me.email).length) }, { label: 'Open tasks', value: String(open.length) },
          { label: 'Overdue', value: String(late.length) }, { label: 'Active projects', value: String(projects.filter((p) => p.data.status === 'Active').length) }],
        tables: [{ title: 'Overdue tasks', cols: ['Due', 'Task', 'Project', 'Assigned to'], person: [3],
          rows: late.slice(0, 25).map((t) => [t.data.due, t.data.title, pname.get(t.data.project) || '', t.data.assignee || '']) }],
        empty: tasks.length || projects.length ? '' : 'Add your projects, then add tasks to them and assign each one.',
      };
    },
  },
  crm: {
    name: 'Power CRM', tagline: 'Clients and contacts, and every call, email and meeting with them.',
    entities: [
      { key: 'contacts', label: 'Contacts', one: 'contact', fields: [
        { key: 'name', label: 'Name', type: 'text', required: true, list: true },
        { key: 'company', label: 'Company', type: 'text', list: true },
        { key: 'email', label: 'Email', type: 'email', list: true },
        { key: 'phone', label: 'Phone', type: 'phone', list: true },
        { key: 'status', label: 'Status', type: 'select', options: ['Lead', 'Prospect', 'Client', 'Former client', 'Other'], default: 'Lead', list: true },
        { key: 'owner', label: 'Owner', type: 'person', default: 'me', list: true },
        { key: 'address', label: 'Address', type: 'longtext' },
        { key: 'notes', label: 'Notes', type: 'longtext' },
      ] },
      { key: 'activities', label: 'Activities', one: 'activity', fields: [
        { key: 'date', label: 'Date', type: 'date', required: true, default: 'today', list: true },
        { key: 'contact', label: 'Contact', type: 'ref', ref: 'contacts', required: true, list: true },
        { key: 'type', label: 'Type', type: 'select', options: ['Call', 'Email', 'Meeting', 'Note', 'To do'], default: 'Call', list: true },
        { key: 'summary', label: 'Summary', type: 'longtext', required: true, list: true },
        { key: 'followUp', label: 'Follow up by', type: 'date', list: true },
        { key: 'by', label: 'By', type: 'person', default: 'me', list: true },
      ] },
    ],
    summary({ contacts, activities }) {
      const cname = new Map(contacts.map((c) => [c.id, c.data.name]));
      const fu = activities.filter((a) => a.data.followUp && a.data.followUp <= addDays(today(), 7)).sort((a, b) => String(a.data.followUp).localeCompare(String(b.data.followUp)));
      return {
        cards: [{ label: 'Contacts', value: String(contacts.length) }, { label: 'Clients', value: String(contacts.filter((c) => c.data.status === 'Client').length) },
          { label: 'Leads and prospects', value: String(contacts.filter((c) => ['Lead', 'Prospect'].includes(c.data.status)).length) },
          { label: 'Activities, last 30 days', value: String(activities.filter((a) => a.data.date >= addDays(today(), -30)).length) }],
        tables: [{ title: 'Follow-ups due this week', cols: ['Follow up by', 'Contact', 'Type', 'Summary'],
          rows: fu.slice(0, 25).map((a) => [a.data.followUp, cname.get(a.data.contact) || '', a.data.type, String(a.data.summary || '').slice(0, 120)]) }],
        empty: contacts.length ? '' : 'Add your contacts, then log calls, emails and meetings under Activities.',
      };
    },
  },
  sales: {
    name: 'Power Sales', tagline: 'Sales pipeline: deals, stages and what is likely to close.',
    entities: [
      { key: 'deals', label: 'Deals', one: 'deal', fields: [
        { key: 'name', label: 'Deal', type: 'text', required: true, list: true },
        { key: 'company', label: 'Company', type: 'text', list: true },
        { key: 'contactName', label: 'Contact', type: 'text', list: true },
        { key: 'contactEmail', label: 'Contact email', type: 'email' },
        { key: 'amount', label: 'Amount', type: 'money', list: true },
        { key: 'stage', label: 'Stage', type: 'select', options: ['Lead', 'Qualified', 'Proposal', 'Negotiation', 'Won', 'Lost'], default: 'Lead', list: true },
        { key: 'closeDate', label: 'Expected close', short: 'Close', type: 'date', list: true },
        { key: 'owner', label: 'Owner', type: 'person', default: 'me', list: true },
        { key: 'notes', label: 'Notes', type: 'longtext' },
      ] },
    ],
    summary({ deals }) {
      const year = today().slice(0, 4);
      const open = deals.filter((d) => !['Won', 'Lost'].includes(d.data.stage));
      const stages = KINDS.sales.entities[0].fields[5].options;
      return {
        cards: [{ label: 'Open pipeline', value: usd(sum(open, (d) => d.data.amount)) }, { label: 'Open deals', value: String(open.length) },
          { label: `Won in ${year}`, value: usd(sum(deals.filter((d) => d.data.stage === 'Won' && String(d.data.closeDate || new Date(d.updatedAt).toISOString()).startsWith(year)), (d) => d.data.amount)) },
          { label: 'Closing in 30 days', value: String(open.filter((d) => d.data.closeDate && d.data.closeDate <= addDays(today(), 30)).length) }],
        tables: [{ title: 'Pipeline by stage', cols: ['Stage', 'Deals', 'Amount'], num: [1, 2],
          rows: stages.map((s) => { const r = deals.filter((d) => d.data.stage === s); return [s, r.length, usd(sum(r, (d) => d.data.amount))]; }) }],
        empty: deals.length ? '' : 'Add each deal you are working on and move it through the stages.',
      };
    },
  },
};
module.exports = { KINDS, today };
