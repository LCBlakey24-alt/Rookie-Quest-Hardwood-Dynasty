/** Intentionally hard-off on every Vercel deployment. No environment variable
 * can activate the staged title server. No existing sign-in, save or route
 * imports the isolated account-link integration. */
export default function unavailable(_request,response){
 response.statusCode=404;
 response.setHeader('Content-Type','application/json; charset=utf-8');
 response.setHeader('Cache-Control','no-store');
 response.setHeader('Referrer-Policy','no-referrer');
 response.setHeader('X-Content-Type-Options','nosniff');
 response.setHeader('X-Robots-Tag','noindex, nofollow');
 response.end('{"status":"unavailable"}');
}
