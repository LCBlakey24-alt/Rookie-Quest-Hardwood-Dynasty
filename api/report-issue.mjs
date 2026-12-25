import { handleBugReport } from '../server/bugReportRequest.mjs';

export default async function handler(req, res) {
  const url = process.env.HARDWOOD_REPORT_DB_URL;
  const token = process.env.HARDWOOD_REPORT_EDGE_TOKEN;
  const hashKey = process.env.HARDWOOD_REPORT_RATE_KEY;
  // Production-only and disabled unless approved retention and private gateway are configured.
  const enabled = process.env.HARDWOOD_REPORT_INBOX_ENABLED === 'true' &&
    typeof url === 'string' && /^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url) &&
    typeof token === 'string' && /^[a-f0-9]{64}$/.test(token) &&
    typeof hashKey === 'string' && hashKey.length >= 32;
  const origins = ['https://hardwoodchampions.vercel.app','https://hoop-dynasty-manager.vercel.app'];
  const outcome = await handleBugReport(req, { enabled, origins, hashKey, store: async (report, rateKey) => {
    const result = await fetch(url+'/functions/v1/hardwood-report-intake', {
      method:'POST',headers:{'Content-Type':'application/json','x-hardwood-report-token':token},
      body:JSON.stringify({report,rateKey}),
    });
    if(!result.ok) throw new Error('Inbox unavailable');
    const data=await result.json();
    return data.outcome;
  } });
  res.setHeader('Cache-Control','no-store');
  res.status(outcome.status).json(outcome.body);
}
