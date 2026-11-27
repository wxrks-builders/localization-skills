import { useTranslations, useLocale } from 'next-intl';

export function Pricing({ plans, invoices }: Props) {
  const t = useTranslations('pricing');
  const locale = useLocale();
  const money = (cents: number, currency: string) =>
    new Intl.NumberFormat(locale, { style: 'currency', currency }).format(cents / 100);
  const overdue = invoices.filter((i) => i.overdue).length;
  const heading = `${plans[0]?.name} · ${t('title')}`;
  const footnote = ' · ' + t('trial.cta');
  return (
    <section className="ms-4 pe-2 text-start">
      <h1 className="text-balance">{t('title')}</h1>
      <p>{t('overdue', { count: overdue })}</p>
      <textarea
        placeholder={t('search.placeholder')}
        onKeyDown={(e) => {
          if (e.key !== 'Enter' || e.nativeEvent.isComposing) return;
          e.preventDefault();
        }}
      />
      {plans.map((p) => (
        <div key={p.id} className="rounded-s-lg border-s-4 start-0 rtl:-scale-x-100">
          <span>{money(p.priceCents, p.currency)}</span>
          <button className="min-w-24 px-4 py-2">{t('trial.cta')}</button>
        </div>
      ))}
      <p>{t('issued', { date: new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(new Date()) })}</p>
      <img src="/hero.png" alt={t('hero.alt')} />
    </section>
  );
}
