// CV scoring is entirely local in ats-checker.js. Retire the legacy public proxy
// so arbitrary internet requests cannot consume shared AI/function capacity.
exports.handler = async () => ({
  statusCode: 410,
  headers: {'Content-Type':'application/json','Cache-Control':'no-store'},
  body: JSON.stringify({error:'Use the browser-based CV checker at https://skillzea.in/'})
});
