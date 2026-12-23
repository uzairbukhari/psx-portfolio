import { DashboardRoute } from '../dashboard-route';
export const metadata = {
  title: 'Holdings | Sipwise',
  description: 'Everything you own, with price, weight and return.',
};
export default function HoldingsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return <DashboardRoute returnTo="/holdings" searchParams={searchParams} />;
}
