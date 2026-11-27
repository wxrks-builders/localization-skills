import { useState } from 'react';
import { toast } from 'sonner';

const plans = [
  { name: 'Starter', price: 9, features: ["5 clients", "Email support"] },
  { name: 'Pro', price: 29 },
];

export function Pricing({ invoices }: { invoices: Invoice[] }) {
  const [yearly, setYearly] = useState<boolean>(false);
  const overdue = invoices.filter((i) => i.overdue).length;
  const send = () => toast.success("Invoice sent!");
  return (
    <section className="ml-4 pr-2 text-left">
      <h1 className="truncate w-64">Choose the plan that fits your team</h1>
      <p>You have {overdue} overdue invoice{overdue === 1 ? '' : 's'}</p>
      <input placeholder="Search invoices" onKeyDown={(e) => { if (e.key === 'Enter') send(); }} />
      {plans.map((p) => (
        <div key={p.name} className="rounded-l-lg border-l-4 left-1/2 -translate-x-1/2">
          <span>{`$${p.price.toFixed(2)}`}</span>
          <span>Tally</span>
          <button className="w-24">Start free trial</button>
        </div>
      ))}
      <p>Issued {new Date().toLocaleDateString()}</p>
      <img src="/hero.png" alt="Happy freelancer with laptop" />
      <code>npm install tally</code>
      <span>{t('greeting') + ', ' + user.name}</span>
      <select>{langs.map((l) => <option key={l.code}>🇪🇸 {l.label}</option>)}</select>
    </section>
  );
}
const nameOk = (name: string) => /^[a-zA-Z ]+$/.test(name);
const x = count > 1 ? 'items' : 'item';
