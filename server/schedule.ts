// The week on the river: which boat sails which route at what time, and how many seats other guests already took.
// The schedule is computed from the date alone, so every server gives the same week without a database.

export type PartOfDay = 'sunrise' | 'morning' | 'afternoon' | 'sunset';

export interface Sailing {
  id: string;
  date: string;
  departs: string;
  minutes: number;
  partOfDay: PartOfDay;
  route: { en: string; ar: string };
  about: { en: string; ar: string };
  boat: { en: string; ar: string };
  capacity: number;
  seatsLeft: number;
  priceEgp: number;
}

interface Departure {
  code: string;
  departs: string;
  minutes: number;
  partOfDay: PartOfDay;
  boat: keyof typeof BOATS;
  priceEgp: number;
  // The days it sails, 0 for Sunday. Every day when left out.
  days?: number[];
  route: { en: string; ar: string };
  about: { en: string; ar: string };
}

export const DAYS_AHEAD = 7;
export const TIME_ZONE = 'Africa/Cairo';

const BOATS = {
  hapi: { name: { en: 'Hapi', ar: 'حابي' }, capacity: 8 },
  nour: { name: { en: 'Nour', ar: 'نور' }, capacity: 10 },
  salma: { name: { en: 'Salma', ar: 'سلمى' }, capacity: 6 },
};

const DEPARTURES: Departure[] = [
  {
    code: 'dawn', departs: '06:15', minutes: 90, partOfDay: 'sunrise', boat: 'hapi', priceEgp: 420,
    route: { en: 'First light', ar: 'أول ضوء' },
    about: {
      en: 'Around Elephantine while the river is flat. Tea on board.',
      ar: 'حول جزيرة إلفنتين والنيل ساكن. الشاي على المركب.',
    },
  },
  {
    code: 'garden', departs: '09:00', minutes: 150, partOfDay: 'morning', boat: 'nour', priceEgp: 380,
    route: { en: 'Botanical Garden', ar: 'الحديقة النباتية' },
    about: {
      en: 'An hour ashore on El Nabatat Island, then back past the granite rocks.',
      ar: 'ساعة على جزيرة النباتات، ثم العودة بين صخور الجرانيت.',
    },
  },
  {
    code: 'heissa', departs: '10:00', minutes: 240, partOfDay: 'morning', boat: 'salma', priceEgp: 760,
    days: [1, 3, 5, 6],
    route: { en: 'Nubian lunch', ar: 'غداء نوبي' },
    about: {
      en: 'Upstream to a Nubian village for a cooked lunch, included.',
      ar: 'جنوبًا إلى قرية نوبية لغداء بيتي، ضمن السعر.',
    },
  },
  {
    code: 'birds', departs: '13:30', minutes: 105, partOfDay: 'afternoon', boat: 'hapi', priceEgp: 450,
    days: [0, 2, 4, 6],
    route: { en: 'Birds of the cataract', ar: 'طيور الشلال' },
    about: {
      en: 'Slow drift through the reeds with a local guide. Binoculars on board.',
      ar: 'إبحار هادئ بين البوص مع مرشد محلي. المناظير على المركب.',
    },
  },
  {
    code: 'sunset', departs: '16:00', minutes: 100, partOfDay: 'sunset', boat: 'nour', priceEgp: 520,
    route: { en: 'Sunset sail', ar: 'إبحار الغروب' },
    about: {
      en: 'West bank dunes as the light goes. The one everybody asks for.',
      ar: 'كثبان البر الغربي وقت الغروب. الرحلة التي يطلبها الجميع.',
    },
  },
  {
    code: 'quiet', departs: '16:20', minutes: 90, partOfDay: 'sunset', boat: 'salma', priceEgp: 640,
    days: [0, 1, 3, 4, 6],
    route: { en: 'Quiet sunset', ar: 'غروب هادئ' },
    about: { en: 'The same light on the smallest boat, six guests at most.', ar: 'الضوء نفسه على أصغر مركب، ستة ضيوف كحد أقصى.' },
  },
];

const cairo = new Intl.DateTimeFormat('en-CA', {
  timeZone: TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
  hourCycle: 'h23',
});

// The date and the time on a clock in Aswan.
export function cairoClock(now: Date): { date: string; time: string } {
  const parts = Object.fromEntries(cairo.formatToParts(now).map(({ type, value }) => [type, value]));
  return { date: `${parts['year']}-${parts['month']}-${parts['day']}`, time: `${parts['hour']}:${parts['minute']}` };
}

function addDays(date: string, days: number): string {
  const day = new Date(`${date}T00:00:00Z`);
  day.setUTCDate(day.getUTCDate() + days);
  return day.toISOString().slice(0, 10);
}

// A fixed number for a text (FNV-1a), so a sailing always has the same guests on every server.
function hash(text: string): number {
  let value = 2166136261;
  for (const letter of text) {
    value = Math.imul(value ^ letter.charCodeAt(0), 16777619) >>> 0;
  }
  return value;
}

function sailingOn(date: string, departure: Departure): Sailing {
  const { code, boat, days: _days, ...shown } = departure;
  const id = `${date}-${code}`;
  const { name, capacity } = BOATS[boat];
  return { id, date, ...shown, boat: name, capacity, seatsLeft: capacity - (hash(id) % (capacity + 1)) };
}

// The sailings of the coming week that have not left yet, in the order they leave.
export function weekOfSailings(now: Date): Sailing[] {
  const { date: today, time } = cairoClock(now);
  return Array.from({ length: DAYS_AHEAD }, (_, index) => addDays(today, index)).flatMap((date) => {
    const weekday = new Date(`${date}T00:00:00Z`).getUTCDay();
    return DEPARTURES
      .filter(({ days, departs }) => (!days || days.includes(weekday)) && (date !== today || departs > time))
      .map((departure) => sailingOn(date, departure));
  });
}
