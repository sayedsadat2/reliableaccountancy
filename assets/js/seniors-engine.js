/* ===== RATES: Service Canada, January to March 2027. Update this block each quarter. ===== */
const R = {
  oas: 765.55,            // full OAS a month, age 65-74 (75+ is 10% more)
  gisSingle: {basic: 966.34, top: 177.12},   // total 1,143.46
  gisCouple: {basic: 638.19, top: 50.11},    // total 688.30
  cppMax65: 1578.42,      // maximum new CPP at 65, January 2027
  ympe: 76700,            // 2027 earnings ceiling
  recoveryStart: 97801,   // OAS recovery tax threshold, 2027 income
  recoveryRate: 0.15,
  gisLimit: {single: 23208, spOAS: 30672, spAllow: 42960, spNone: 55632}  // full-OAS income cut-offs
};
const floor4 = x => Math.floor(x / 4) * 4;
const countedWork = w => Math.max(0, w - Math.min(w, 5000) - 0.5 * Math.min(Math.max(w - 5000, 0), 10000));
function cppAt(cpp65, start) {
  const m = Math.round((start - 65) * 12);
  return cpp65 * (1 + (m < 0 ? 0.006 : 0.007) * m);
}
/* OAS a month before the age-75 increase. res65 = years in Canada after 18, counted at age 65. */
function oasBase(res65, start) {
  const atStart = res65 + (start - 65);
  if (Math.floor(atStart) < 10) return 0;
  const defer = 1 + 0.006 * Math.round((start - 65) * 12);
  const a = Math.floor(res65) >= 10 ? Math.min(40, Math.floor(res65)) / 40 * defer : 0;  // deferral increase
  const b = Math.min(40, Math.floor(atStart)) / 40;                                        // or extra residence years
  return R.oas * Math.max(a, b);
}
/* GIS a month. status: single | spOAS | spNone | spAllow. income = annual income that counts (couple: combined). */
function gisMonthly(status, income, oasBefore75) {
  const rate = (status === 'single' || status === 'spNone') ? R.gisSingle : R.gisCouple;
  let base = status === 'single' ? income / 12 : income / 24;
  if (status === 'spNone') base = Math.max(0, income / 24 - Math.ceil(R.oas / 4) * 4 / 2);
  if (status === 'spAllow') base = Math.max(0, income / 24 - Math.ceil(R.oas * 4 / 3 / 4) * 4 / 2);
  const c = status === 'single' ? Math.max(0, income - 2000) / 12 : Math.max(0, income - 4000) / 24;
  const shortfall = Math.max(0, R.oas - oasBefore75);   // partial OAS: GIS makes up the difference
  const basic = Math.max(0, rate.basic + shortfall - Math.floor(base / 2));
  const top = Math.max(0, rate.top - floor4(c) / 4);
  return Math.round((basic + top) * 100) / 100;
}
/* Residence, legal status and sponsorship tests (Service Canada rules).
   p.outside: living outside Canada. p.legal === false: not a citizen or legal resident.
   p.sponsor: no | yes | exception | before (before = agreement or qualification predates October 1, 2025). */
function startOas(p) {
  return p.outside || p.fixedStart ? p.oasStart : Math.max(p.oasStart, 65 + Math.ceil(10 - p.res65));
}
function rules(p) {
  const years = Math.floor(p.res65 + (startOas(p) - 65)), need = p.outside ? 20 : 10;
  const oas = p.legal !== false && years >= need;
  const gis = !oas || p.outside ? 'no' : p.sponsor === 'before' ? 'ask' : p.sponsor === 'yes' || (p.sponsored && p.sponsor !== 'exception') ? 'no' : 'yes';
  return {years, need, oas, gis};
}
/* The conditions shown to the visitor. r = yearAt(p, age). */
function eligibility(p, r) {
  const k = rules(p), sponsored = p.sponsor === 'yes' || (p.sponsored && p.sponsor !== 'before');
  const limit = R.gisLimit[p.status], partial = oasBase(p.res65, startOas(p)) < R.oas - 0.01;
  const oas = [
    [true, 'Age 65 or older when payments start'],
    [p.legal !== false, p.outside ? 'Canadian citizen or legal resident on the day before you left Canada' : 'Canadian citizen or legal resident when your application is approved'],
    [k.years >= k.need, `At least ${k.need} years in Canada after age 18 (${p.outside ? 'living outside Canada' : 'living in Canada'}). You entered ${Math.max(0, k.years)}.`]
  ];
  const gis = [
    [k.oas, 'You receive the OAS pension'],
    [!p.outside, 'You live in Canada. GIS stops after more than 6 months away.'],
    [p.sponsor === 'before' ? null : !sponsored, p.sponsor === 'before' ? 'Sponsorship from before October 1, 2025: ask Service Canada which rules apply to you' : 'Not under a sponsorship agreement']
  ];
  if (k.oas && k.gis === 'yes') gis.push([r.gis > 0, `Income low enough. Income counted here: $${Math.round(r.income).toLocaleString('en-CA')} a year${partial ? ' (the limit is different with a partial OAS pension)' : `; limit $${limit.toLocaleString('en-CA')}`}.`]);
  return {oas, gis, oasState: k.oas ? 'yes' : 'no',
    gisState: k.gis === 'yes' && !(r.gis > 0) ? 'no' : k.gis};
}
/* One year at a given age. p = the visitor's answers. */
function yearAt(p, age) {
  const cpp = age >= p.cppStart ? p.cppFixed ?? cppAt(p.cpp65, p.cppStart) : 0;
  const k = rules(p);
  const s = startOas(p);
  const before75 = age >= s && k.oas ? oasBase(p.res65, s) : 0;
  const oas = before75 * (age >= 75 ? 1.1 : 1);
  const work = age < p.stopWork ? p.work : 0;
  const couple = p.status !== 'single';
  const income = cpp * 12 + p.other + countedWork(work)
    + (couple ? p.spCpp * 12 + p.spOther + countedWork(p.spWork) : 0);
  const overLimit = before75 >= R.oas - 0.01 && income >= R.gisLimit[p.status];
  const gis = (before75 > 0 && age >= 65 && k.gis === 'yes' && !overLimit) ? gisMonthly(p.status, income, before75) : 0;
  const net = oas * 12 + cpp * 12 + p.other + work;
  const recovery = Math.min(oas * 12, Math.max(0, net - R.recoveryStart) * R.recoveryRate);
  return {age, cpp, oas, gis, work, income, recovery,
          monthly: cpp + oas + gis - recovery / 12,
          annual: (cpp + oas + gis) * 12 - recovery};
}
function project(p, from, to) {
  const rows = [];
  for (let a = from; a <= to; a++) rows.push(yearAt(p, a));
  return {rows, total: rows.reduce((s, r) => s + r.annual, 0)};
}
