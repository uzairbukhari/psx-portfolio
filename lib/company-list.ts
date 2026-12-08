// The shared company directory as one short list (symbol, name, sector) for the phone's company search. Public data:
// the same for everyone, takes no parameters, so asking for it says nothing about what anyone holds.
import { readableSector } from './company-directory.ts';

type ListDb = {
  prepare(sql: string): { all<T>(): Promise<{ results: T[] }> };
};

export type ListedCompany = { ticker: string; name: string; sector: string };

type StoredCompany = { ticker: string; name: string; sector_name: string | null; listing_status: string | null };

export async function readCompanyList(db: ListDb): Promise<ListedCompany[]> {
  const rows = await db
    .prepare(
      "SELECT ticker,name,sector_name,listing_status FROM security_catalog WHERE resolution_status='resolved' AND (listing_status IS NULL OR listing_status<>'delisted') ORDER BY ticker",
    )
    .all<StoredCompany>();
  return rows.results
    .filter((r) => r.ticker && r.name)
    .map((r) => ({ ticker: r.ticker, name: r.name, sector: readableSector(r.sector_name ?? '') }));
}
