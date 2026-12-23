import { DashboardRoute } from '../dashboard-route';
export const metadata = {
  title: 'Rebalance | Sipwise',
  description: 'Target mix, drift and the exact trades that close it.',
};
export default function RebalancePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return <DashboardRoute returnTo="/rebalance" searchParams={searchParams} />;
}
