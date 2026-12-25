import { createClient } from '@supabase/supabase-js';
import { handleBugReport } from '../server/bugReportRequest.mjs';

export default async function handler(req, res) {
  const url = process.env.HARDWOOD_REPORT_DB_URL;
  const key = process.env.HARDWOOD_REPORT_DB_SECRET;
  const hashKey = process.env.HARDWOOD_REPORT_RATE_KEY;
  // Disabled unless a private inbox and retention job have been provisioned and verified.
  const enabled = process.env.HARDWOOD_REPORT_INBOX_ENABLED === 'true' &&
    typeof url === 'string' && /^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url) &&
    typeof key === 'string' && key.length > 20 && typeof hashKey === 'string' && hashKey.length >= 32;
  const origins = ['https://hardwoodchampions.vercel.app','https://hoop-dynasty-manager.vercel.app'];
  const outcome = await handleBugReport(req, { enabled, origins, hashKey, store: async (report, rateKey) => {
    const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
    const { data, error } = await db.rpc('hardwood_submit_report', { report_data: report, sender_key: rateKey });
    if (error) throw new Error('Inbox unavailable');
    return data;
  } });
  res.setHeader('Cache-Control','no-store');
  res.status(outcome.status).json(outcome.body);
}
