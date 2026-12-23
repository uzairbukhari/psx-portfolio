import { DashboardRoute } from '../dashboard-route';
export const metadata = {
  title: 'Income | Sipwise',
  description: 'Dividends received and expected, and your cash flow.',
};
export default function IncomePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return <DashboardRoute returnTo="/income" searchParams={searchParams} />;
}
