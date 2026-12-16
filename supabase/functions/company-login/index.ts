// An unassigned address receives no OTP. Always return the same public result
// for assigned/unassigned emails to avoid exposing recruiter membership.
import { createClient } from "npm:@supabase/supabase-js@2.45.4";
const allowedOrigins = new Set(["https://skillzea.in","https://www.skillzea.in","https://skillzeaindia.netlify.app"]);
Deno.serve(async (req) => {
  const origin = req.headers.get("origin") || "";
  const headers = {
    "Access-Control-Allow-Origin": allowedOrigins.has(origin) ? origin : "https://skillzea.in",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
    "Content-Type": "application/json",
    "Cache-Control": "no-store"
  };
  const response = (status=200) => new Response(JSON.stringify({ok: status===200}), {status,headers});
  if(req.method==="OPTIONS") return new Response(null,{status:204,headers});
  if(req.method!=="POST" || (origin && !allowedOrigins.has(origin))) return response(403);
  try {
    const {email:input} = await req.json();
    const email = typeof input==="string" ? input.trim().toLowerCase() : "";
    if(email.length>254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return response(400);
    const url=Deno.env.get("SUPABASE_URL")!, service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const secretClient=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}});
    const {data,error}=await secretClient.from("opportunity_recruiters")
      .select("opportunity_id,opportunities!inner(application_question)")
      .eq("recruiter_email",email).eq("access_enabled",true)
      .not("opportunities.application_question","is",null).limit(1);
    if(error) {console.error("Assignment lookup failed",error.code);return response(503);}
    if(data?.length) {
      const authClient=createClient(url,Deno.env.get("SUPABASE_ANON_KEY")!,{auth:{persistSession:false,autoRefreshToken:false}});
      const {error:otpError}=await authClient.auth.signInWithOtp({email,options:{emailRedirectTo:"https://skillzea.in/?portal=company"}});
      // Never expose the membership of an email through a differing response.
      if(otpError) console.error("Company OTP request was not accepted",otpError.code);
    }
    return response();
  } catch { return response(503); }
});
