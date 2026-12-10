/**
 * TRINITY9 — Rolling Macro Economic Calendar & Catalyst Radar Service
 * Dynamically rolls monthly/quarterly central-bank & macro schedules relative to today
 * so countdowns and event dates never expire cleanly into the past.
 */

function nextMonthlySlot(dayOfMonth, hourUtc, minUtc = 30) {
  const now = new Date();
  let candidate = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), dayOfMonth, hourUtc, minUtc, 0));
  if (candidate.getTime() <= now.getTime()) {
    candidate = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, dayOfMonth, hourUtc, minUtc, 0));
  }
  return candidate.toISOString();
}

function nextQuarterlySlot(monthIndicesZeroBased, dayOfMonth, hourUtc, minUtc = 0) {
  const now = new Date();
  const yr = now.getUTCFullYear();
  for (const offsetYr of [yr, yr + 1]) {
    for (const m of monthIndicesZeroBased) {
      const c = new Date(Date.UTC(offsetYr, m, dayOfMonth, hourUtc, minUtc, 0));
      if (c.getTime() > now.getTime()) return c.toISOString();
    }
  }
  return new Date(Date.UTC(yr + 1, monthIndicesZeroBased[0], dayOfMonth, hourUtc, minUtc, 0)).toISOString();
}

function fmtShortDate(iso) {
  return new Date(iso).toISOString().slice(0, 10);
}

export class CalendarService {
  constructor() {
    this.buildDynamicSchedule();
  }

  buildDynamicSchedule() {
    const fomcIso = nextQuarterlySlot([0, 2, 4, 5, 6, 8, 9, 11], 18, 18, 0);
    const rbiIso = nextQuarterlySlot([1, 3, 5, 7, 9, 11], 6, 4, 30);
    const cpiIso = nextMonthlySlot(13, 13, 30);
    const nfpIso = nextMonthlySlot(5, 13, 30);
    const ecbIso = nextQuarterlySlot([0, 2, 3, 5, 6, 8, 9, 11], 19, 13, 15);
    const bojIso = nextQuarterlySlot([0, 2, 3, 5, 6, 8, 9, 11], 20, 3, 0);

    this.events = [
      {
        id: 'fomc-next',
        title: 'FOMC Interest Rate Decision & Policy Statement',
        category: 'Central Bank',
        region: 'US',
        flag: '🇺🇸',
        date: fomcIso,
        impact: 'HIGH',
        forecast: '3.75% – 4.00%',
        previous: '3.75% – 4.00%',
        actual: null,
        description: `Next Federal Reserve policy window (${fmtShortDate(fomcIso)}) with FOMC statement & economic projections.`
      },
      {
        id: 'rbi-mpc-next',
        title: 'RBI Monetary Policy Committee (MPC) Repo Rate Decision',
        category: 'Central Bank',
        region: 'IN',
        flag: '🇮🇳',
        date: rbiIso,
        impact: 'HIGH',
        forecast: '6.00%',
        previous: '6.00%',
        actual: null,
        description: `Reserve Bank of India policy repo decision (${fmtShortDate(rbiIso)}) and domestic liquidity stance.`
      },
      {
        id: 'cpi-us-next',
        title: 'US Consumer Price Index (CPI YoY)',
        category: 'Inflation',
        region: 'US',
        flag: '🇺🇸',
        date: cpiIso,
        impact: 'HIGH',
        forecast: 'Core PCE ~3.26%',
        previous: '3.26%',
        actual: null,
        description: `Monthly US inflation telemetry release (${fmtShortDate(cpiIso)}) measuring consumer price trends.`
      },
      {
        id: 'nfp-us-next',
        title: 'US Non-Farm Payrolls & Unemployment Rate',
        category: 'Labor',
        region: 'US',
        flag: '🇺🇸',
        date: nfpIso,
        impact: 'HIGH',
        forecast: 'Monthly Jobs',
        previous: 'Live Cycle',
        actual: null,
        description: `Bureau of Labor Statistics payrolls & unemployment update (${fmtShortDate(nfpIso)}).`
      },
      {
        id: 'ecb-rate-next',
        title: 'ECB Governing Council Policy Meeting',
        category: 'Central Bank',
        region: 'EU',
        flag: '🇪🇺',
        date: ecbIso,
        impact: 'HIGH',
        forecast: '2.50%',
        previous: '2.50%',
        actual: null,
        description: `European Central Bank Deposit Facility Rate review (${fmtShortDate(ecbIso)}).`
      },
      {
        id: 'boj-policy-next',
        title: 'Bank of Japan Policy Rate Decision',
        category: 'Central Bank',
        region: 'JP',
        flag: '🇯🇵',
        date: bojIso,
        impact: 'HIGH',
        forecast: 'Policy Review',
        previous: 'BoJ Target',
        actual: null,
        description: `Bank of Japan monetary policy statement and JGB yield outlook (${fmtShortDate(bojIso)}).`
      }
    ].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

    this.earningsMatrix = [
      { symbol: 'NVDA', company: 'NVIDIA Corp', date: fmtShortDate(nextQuarterlySlot([1, 4, 7, 10], 21, 21, 0)), epsForecast: 'Upcoming Qtr', epsPrev: 'Prior Beat', trackRecord: 'Quarterly Watch' },
      { symbol: 'AAPL', company: 'Apple Inc.', date: fmtShortDate(nextQuarterlySlot([0, 3, 6, 9], 29, 21, 30)), epsForecast: 'Upcoming Qtr', epsPrev: 'Prior Beat', trackRecord: 'Quarterly Watch' },
      { symbol: 'MSFT', company: 'Microsoft Corp', date: fmtShortDate(nextQuarterlySlot([0, 3, 6, 9], 25, 21, 0)), epsForecast: 'Upcoming Qtr', epsPrev: 'Prior Beat', trackRecord: 'Quarterly Watch' },
      { symbol: 'RELIANCE', company: 'Reliance Industries (NSE)', date: fmtShortDate(nextQuarterlySlot([0, 3, 6, 9], 18, 12, 0)), epsForecast: 'Upcoming Qtr', epsPrev: 'NSE Filing', trackRecord: 'India Bellwether' },
      { symbol: 'HDFCBANK', company: 'HDFC Bank Ltd (NSE)', date: fmtShortDate(nextQuarterlySlot([0, 3, 6, 9], 16, 11, 30)), epsForecast: 'Upcoming Qtr', epsPrev: 'NSE Filing', trackRecord: 'India Banking' }
    ];
  }

  getEvents(regionFilter = 'ALL') {
    this.buildDynamicSchedule();
    if (regionFilter === 'ALL') return this.events;
    return this.events.filter(e => e.region === regionFilter);
  }

  getUpcomingEvent() {
    this.buildDynamicSchedule();
    const now = new Date().getTime();
    return this.events.find(e => new Date(e.date).getTime() > now) || this.events[0];
  }

  getEarningsMatrix() {
    this.buildDynamicSchedule();
    return this.earningsMatrix;
  }

  calculateCountdown(targetDateStr) {
    const now = new Date().getTime();
    const target = new Date(targetDateStr).getTime();
    const diff = target - now;

    if (diff <= 0) {
      return { days: 0, hours: 0, mins: 0, secs: 0, expired: true };
    }

    const days = Math.floor(diff / (1000 * 60 * 60 * 24));
    const hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
    const mins = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
    const secs = Math.floor((diff % (1000 * 60)) / 1000);

    return { days, hours, mins, secs, expired: false };
  }
}

export const calendarService = new CalendarService();
