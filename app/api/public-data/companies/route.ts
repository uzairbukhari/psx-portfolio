import { waitUntil } from 'cloudflare:workers';
import { db, failure, identity } from '@/lib/server';
import { edgeCached } from '@/lib/edge-cache';
import { readCompanyList } from '@/lib/company-list';

/** Every resolved, listed company in the shared directory. Takes no parameters; the phone searches it on the device. */
export async function GET(req: Request) {
  try {
    await identity(req);
    // Identical for every user and changes only when the directory scraper runs: cached for hours.
    const companies = await edgeCached('company-list', 6 * 3600, () => readCompanyList(db()), waitUntil);
    return Response.json({ companies }, { headers: { 'Cache-Control': 'private, max-age=21600' } });
  } catch (e) {
    return failure(e, undefined, req);
  }
}
