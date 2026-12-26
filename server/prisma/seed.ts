import {
  AcType,
  BusCategory,
  Deck,
  Gender,
  PointType,
  PrismaClient,
  Role,
  SeatType,
} from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

// ─── Helpers ──────────────────────────────────────────────

/** Returns today's date string in IST (YYYY-MM-DD) */
function getTodayISTDateString(): string {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return formatter.format(new Date()); // en-CA yields YYYY-MM-DD
}

/** Add calendar days to a YYYY-MM-DD string */
function addDaysToDateStr(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

/** Convert an IST calendar date + HH:mm into a UTC Date object */
function istToUtcDate(dateStr: string, hour: number, minute: number): Date {
  const hh = String(hour).padStart(2, '0');
  const mm = String(minute).padStart(2, '0');
  return new Date(`${dateStr}T${hh}:${mm}:00+05:30`);
}

// ─── Seat Layout Generators ───────────────────────────────

interface SeatTemplate {
  seatNumber: string;
  deck: Deck;
  seatType: SeatType;
  rowIndex: number;
  colIndex: number;
  isWindow: boolean;
  isLadiesOnly: boolean;
  priceOffset: number;
}

function generateSeats(layoutCode: string): SeatTemplate[] {
  const seats: SeatTemplate[] = [];

  if (layoutCode === '2+1_SLEEPER') {
    // 5 rows x (1 left + 2 right) on LOWER and UPPER = 30 sleeper berths
    for (const deck of [Deck.LOWER, Deck.UPPER]) {
      const prefix = deck === Deck.LOWER ? 'L' : 'U';
      let num = 1;
      for (let row = 0; row < 5; row++) {
        seats.push({
          seatNumber: `${prefix}${num++}`,
          deck,
          seatType: SeatType.SLEEPER,
          rowIndex: row,
          colIndex: 0,
          isWindow: true,
          isLadiesOnly: row === 0,
          priceOffset: deck === Deck.LOWER ? 100 : 0,
        });
        seats.push({
          seatNumber: `${prefix}${num++}`,
          deck,
          seatType: SeatType.SLEEPER,
          rowIndex: row,
          colIndex: 2,
          isWindow: false,
          isLadiesOnly: false,
          priceOffset: deck === Deck.LOWER ? 50 : 0,
        });
        seats.push({
          seatNumber: `${prefix}${num++}`,
          deck,
          seatType: SeatType.SLEEPER,
          rowIndex: row,
          colIndex: 3,
          isWindow: true,
          isLadiesOnly: false,
          priceOffset: deck === Deck.LOWER ? 50 : 0,
        });
      }
    }
  } else if (layoutCode === '2+2_SEATER') {
    // 10 rows x 4 seats = 40 seater seats (lower deck)
    for (let row = 0; row < 10; row++) {
      const letters = ['A', 'B', 'C', 'D'];
      const cols = [0, 1, 3, 4];
      for (let i = 0; i < 4; i++) {
        seats.push({
          seatNumber: `${row + 1}${letters[i]}`,
          deck: Deck.LOWER,
          seatType: SeatType.SEATER,
          rowIndex: row,
          colIndex: cols[i],
          isWindow: i === 0 || i === 3,
          isLadiesOnly: row === 1 && (i === 0 || i === 1),
          priceOffset: i === 0 || i === 3 ? 20 : 0,
        });
      }
    }
  } else {
    // 2+1_HYBRID: Lower = 8 rows x 3 semi-sleepers (24) + Upper = 4 rows x 3 sleepers (12) = 36
    let lNum = 1;
    for (let row = 0; row < 8; row++) {
      seats.push({
        seatNumber: `L${lNum++}`,
        deck: Deck.LOWER,
        seatType: SeatType.SEATER,
        rowIndex: row,
        colIndex: 0,
        isWindow: true,
        isLadiesOnly: row === 0,
        priceOffset: 0,
      });
      seats.push({
        seatNumber: `L${lNum++}`,
        deck: Deck.LOWER,
        seatType: SeatType.SEATER,
        rowIndex: row,
        colIndex: 2,
        isWindow: false,
        isLadiesOnly: false,
        priceOffset: 0,
      });
      seats.push({
        seatNumber: `L${lNum++}`,
        deck: Deck.LOWER,
        seatType: SeatType.SEATER,
        rowIndex: row,
        colIndex: 3,
        isWindow: true,
        isLadiesOnly: false,
        priceOffset: 0,
      });
    }
    let uNum = 1;
    for (let row = 0; row < 4; row++) {
      seats.push({
        seatNumber: `U${uNum++}`,
        deck: Deck.UPPER,
        seatType: SeatType.SLEEPER,
        rowIndex: row,
        colIndex: 0,
        isWindow: true,
        isLadiesOnly: row === 0,
        priceOffset: 150,
      });
      seats.push({
        seatNumber: `U${uNum++}`,
        deck: Deck.UPPER,
        seatType: SeatType.SLEEPER,
        rowIndex: row,
        colIndex: 2,
        isWindow: false,
        isLadiesOnly: false,
        priceOffset: 120,
      });
      seats.push({
        seatNumber: `U${uNum++}`,
        deck: Deck.UPPER,
        seatType: SeatType.SLEEPER,
        rowIndex: row,
        colIndex: 3,
        isWindow: true,
        isLadiesOnly: false,
        priceOffset: 120,
      });
    }
  }

  return seats;
}

// ─── Reference Indian Data ────────────────────────────────

const CITIES = [
  { name: 'Bengaluru', state: 'Karnataka', code: 'BLR' },
  { name: 'Mysuru', state: 'Karnataka', code: 'MYS' },
  { name: 'Mangaluru', state: 'Karnataka', code: 'IXE' },
  { name: 'Hubballi', state: 'Karnataka', code: 'HBX' },
  { name: 'Chennai', state: 'Tamil Nadu', code: 'MAA' },
  { name: 'Hyderabad', state: 'Telangana', code: 'HYD' },
  { name: 'Mumbai', state: 'Maharashtra', code: 'BOM' },
  { name: 'Pune', state: 'Maharashtra', code: 'PNQ' },
  { name: 'Goa', state: 'Goa', code: 'GOI' },
  { name: 'Delhi', state: 'Delhi NCR', code: 'DEL' },
  { name: 'Jaipur', state: 'Rajasthan', code: 'JAI' },
  { name: 'Agra', state: 'Uttar Pradesh', code: 'AGR' },
];

const CITY_POINTS: Record<string, Array<{ name: string; landmark: string }>> = {
  Bengaluru: [
    { name: 'Majestic (KBS)', landmark: 'Platform 8, Kempegowda Bus Station' },
    { name: 'Silk Board', landmark: 'Near Central Silk Board Flyover' },
    { name: 'Electronic City', landmark: 'Toll Plaza Bus Bay, Phase 1' },
    { name: 'Hebbal', landmark: 'Opp. Esteem Mall Bus Stop' },
  ],
  Mysuru: [
    { name: 'Suburban Bus Stand', landmark: 'KSRTC Main Terminal, Bay 4' },
    { name: 'Columbia Asia Circle', landmark: 'Ring Road Junction' },
    { name: 'JSS Layout', landmark: 'Near Bannur Road Signal' },
  ],
  Mangaluru: [
    { name: 'Bejai KSRTC', landmark: 'KSRTC Main Bus Stand' },
    { name: 'Pumpwell Circle', landmark: 'Mahaveer Circle Highway Bay' },
    { name: 'Surathkal', landmark: 'NITK Main Gate Bus Stop' },
  ],
  Hubballi: [
    { name: 'Gokul Road Bus Stand', landmark: 'Opp. Urban Oasis Mall' },
    { name: 'Old Bus Stand', landmark: 'Near CBT Circle' },
    { name: 'Vidyanagar', landmark: 'KLE Tech Gate Bus Bay' },
  ],
  Chennai: [
    { name: 'Koyambedu (CMBT)', landmark: 'Omni Bus Terminus, Gate 2' },
    { name: 'Guindy', landmark: 'Near Kathipara Flyover' },
    { name: 'Tambaram', landmark: 'Opp. Tambaram Railway Station' },
    { name: 'Perungalathur', landmark: 'GST Road Bus Stop' },
  ],
  Hyderabad: [
    { name: 'MGBS (Imlibun)', landmark: 'Platform 14, Main Terminal' },
    { name: 'Ameerpet', landmark: 'Near Metro Station Exit B' },
    { name: 'Kukatpally', landmark: 'JNTU Bus Bay, NH-65' },
    { name: 'Gachibowli', landmark: 'ORR Junction Pickup Point' },
  ],
  Mumbai: [
    { name: 'Dadar East', landmark: 'Near Swaminarayan Temple' },
    { name: 'Borivali West', landmark: 'Gokul Hotel, National Park' },
    { name: 'Sion Circle', landmark: 'Opp. Sion Hospital Gate' },
    { name: 'Vashi', landmark: 'Vashi Plaza Highway Stop' },
  ],
  Pune: [
    { name: 'Wakad', landmark: 'Near Hinjewadi Flyover' },
    { name: 'Swargate', landmark: 'MSRTC Bus Depot Gate 1' },
    { name: 'Shivajinagar', landmark: 'Near Pune Station Road' },
    { name: 'Katraj', landmark: 'Katraj Chowk Bus Stop' },
  ],
  Goa: [
    { name: 'Panaji (KTC)', landmark: 'Kadamba Bus Terminus' },
    { name: 'Mapusa', landmark: 'Mapusa Gandhi Circle' },
    { name: 'Margao', landmark: 'KTC Margao Stand' },
  ],
  Delhi: [
    { name: 'ISBT Kashmere Gate', landmark: 'Gate 5, Metro Plaza' },
    { name: 'Dhaula Kuan', landmark: 'Opp. Military Hospital' },
    { name: 'Akshardham', landmark: 'Near Akshardham Metro Pillar 34' },
  ],
  Jaipur: [
    { name: 'Sindhi Camp', landmark: 'Platform 6, Central Bus Stand' },
    { name: 'Narayan Singh Circle', landmark: 'Near Tonk Road' },
    { name: '200 Feet Bypass', landmark: 'Ajmer Road Highway Bay' },
  ],
  Agra: [
    { name: 'Idgah Bus Stand', landmark: 'Main Terminal Entry' },
    { name: 'ISBT Agra', landmark: 'NH-19 Highway Bay' },
    { name: 'Water Works', landmark: 'Near Yamuna Expressway Entry' },
  ],
};

const BUSES = [
  {
    operatorName: 'KSRTC Airavat Club Class',
    busNumber: 'KA-01-F-9201',
    busName: 'Volvo 9600 Multi-Axle',
    acType: AcType.AC,
    category: BusCategory.SEMI_SLEEPER,
    layoutCode: '2+1_HYBRID',
    amenities: ['WiFi', 'Charging Point', 'Water Bottle', 'GPS Tracking', 'Blanket'],
    ratingAvg: 4.6,
    ratingCount: 342,
  },
  {
    operatorName: 'VRL Travels',
    busNumber: 'KA-25-AA-4410',
    busName: 'I-Shift AC Sleeper',
    acType: AcType.AC,
    category: BusCategory.SLEEPER,
    layoutCode: '2+1_SLEEPER',
    amenities: ['Charging Point', 'Blanket', 'Pillow', 'Reading Light', 'GPS Tracking'],
    ratingAvg: 4.5,
    ratingCount: 518,
  },
  {
    operatorName: 'Orange Tours & Travels',
    busNumber: 'TS-09-UB-7782',
    busName: 'Bharat Benz AC Sleeper',
    acType: AcType.AC,
    category: BusCategory.SLEEPER,
    layoutCode: '2+1_SLEEPER',
    amenities: ['WiFi', 'Charging Point', 'Blanket', 'Water Bottle', 'CCTV'],
    ratingAvg: 4.4,
    ratingCount: 289,
  },
  {
    operatorName: 'SRS Travels',
    busNumber: 'KA-01-AG-3318',
    busName: 'Scania AC Seater',
    acType: AcType.AC,
    category: BusCategory.SEATER,
    layoutCode: '2+2_SEATER',
    amenities: ['Charging Point', 'Water Bottle', 'Emergency Exit', 'GPS Tracking'],
    ratingAvg: 4.1,
    ratingCount: 194,
  },
  {
    operatorName: 'Sugama Tourist',
    busNumber: 'KA-19-D-8820',
    busName: 'Non-AC Sleeper Coach',
    acType: AcType.NON_AC,
    category: BusCategory.SLEEPER,
    layoutCode: '2+1_SLEEPER',
    amenities: ['Charging Point', 'Reading Light', 'Emergency Exit'],
    ratingAvg: 3.9,
    ratingCount: 147,
  },
  {
    operatorName: 'KSRTC Rajahamsa',
    busNumber: 'KA-09-F-5543',
    busName: 'Executive Non-AC Seater',
    acType: AcType.NON_AC,
    category: BusCategory.SEATER,
    layoutCode: '2+2_SEATER',
    amenities: ['GPS Tracking', 'Emergency Exit'],
    ratingAvg: 4.0,
    ratingCount: 412,
  },
  {
    operatorName: 'Neeta Volvo',
    busNumber: 'MH-04-GP-6120',
    busName: 'Mercedes Multi-Axle AC',
    acType: AcType.AC,
    category: BusCategory.SEMI_SLEEPER,
    layoutCode: '2+1_HYBRID',
    amenities: ['WiFi', 'Charging Point', 'Blanket', 'Snacks', 'GPS Tracking'],
    ratingAvg: 4.3,
    ratingCount: 376,
  },
  {
    operatorName: 'Purple Metrolink',
    busNumber: 'MH-12-PQ-2049',
    busName: 'Electric AC Seater',
    acType: AcType.AC,
    category: BusCategory.SEATER,
    layoutCode: '2+2_SEATER',
    amenities: ['WiFi', 'Charging Point', 'Zero Emission', 'CCTV'],
    ratingAvg: 4.7,
    ratingCount: 229,
  },
  {
    operatorName: 'Paulo Travels',
    busNumber: 'GA-07-T-3011',
    busName: 'Konkan AC Sleeper',
    acType: AcType.AC,
    category: BusCategory.SLEEPER,
    layoutCode: '2+1_SLEEPER',
    amenities: ['Charging Point', 'Blanket', 'Pillow', 'Water Bottle'],
    ratingAvg: 4.4,
    ratingCount: 263,
  },
  {
    operatorName: 'IntrCity SmartBus',
    busNumber: 'DL-01-PD-9940',
    busName: 'SmartBus AC Lounge Sleeper',
    acType: AcType.AC,
    category: BusCategory.SLEEPER,
    layoutCode: '2+1_SLEEPER',
    amenities: ['WiFi', 'Washroom', 'Charging Point', 'Blanket', 'CCTV', 'GPS Tracking'],
    ratingAvg: 4.8,
    ratingCount: 641,
  },
  {
    operatorName: 'RSRTC Volvo',
    busNumber: 'RJ-14-PC-7721',
    busName: 'Pink City Express Non-AC',
    acType: AcType.NON_AC,
    category: BusCategory.SEATER,
    layoutCode: '2+2_SEATER',
    amenities: ['Water Bottle', 'Emergency Exit'],
    ratingAvg: 3.8,
    ratingCount: 165,
  },
  {
    operatorName: 'Zingbus Maxx',
    busNumber: 'UP-80-ET-5102',
    busName: 'Taj Expressway AC Seater',
    acType: AcType.AC,
    category: BusCategory.SEATER,
    layoutCode: '2+2_SEATER',
    amenities: ['WiFi', 'Charging Point', 'Water Bottle', 'Live Tracking'],
    ratingAvg: 4.5,
    ratingCount: 304,
  },
];

// Bidirectional route definitions (distanceKm, durationMins, baseFare in INR)
const ROUTE_DEFS: Array<{ from: string; to: string; km: number; mins: number; fare: number }> = [
  { from: 'Bengaluru', to: 'Mysuru', km: 145, mins: 185, fare: 380 },
  { from: 'Mysuru', to: 'Bengaluru', km: 145, mins: 185, fare: 380 },
  { from: 'Bengaluru', to: 'Mangaluru', km: 352, mins: 460, fare: 790 },
  { from: 'Mangaluru', to: 'Bengaluru', km: 352, mins: 460, fare: 790 },
  { from: 'Bengaluru', to: 'Hubballi', km: 412, mins: 450, fare: 860 },
  { from: 'Hubballi', to: 'Bengaluru', km: 412, mins: 450, fare: 860 },
  { from: 'Bengaluru', to: 'Chennai', km: 348, mins: 390, fare: 720 },
  { from: 'Chennai', to: 'Bengaluru', km: 348, mins: 390, fare: 720 },
  { from: 'Bengaluru', to: 'Hyderabad', km: 575, mins: 540, fare: 1150 },
  { from: 'Hyderabad', to: 'Bengaluru', km: 575, mins: 540, fare: 1150 },
  { from: 'Bengaluru', to: 'Goa', km: 560, mins: 660, fare: 1380 },
  { from: 'Goa', to: 'Bengaluru', km: 560, mins: 660, fare: 1380 },
  { from: 'Mumbai', to: 'Pune', km: 150, mins: 210, fare: 460 },
  { from: 'Pune', to: 'Mumbai', km: 150, mins: 210, fare: 460 },
  { from: 'Mumbai', to: 'Goa', km: 588, mins: 690, fare: 1450 },
  { from: 'Goa', to: 'Mumbai', km: 588, mins: 690, fare: 1450 },
  { from: 'Pune', to: 'Hyderabad', km: 562, mins: 600, fare: 1190 },
  { from: 'Hyderabad', to: 'Chennai', km: 626, mins: 660, fare: 1250 },
  { from: 'Delhi', to: 'Jaipur', km: 280, mins: 330, fare: 640 },
  { from: 'Jaipur', to: 'Delhi', km: 280, mins: 330, fare: 640 },
  { from: 'Delhi', to: 'Agra', km: 235, mins: 240, fare: 520 },
  { from: 'Agra', to: 'Delhi', km: 235, mins: 240, fare: 520 },
  { from: 'Jaipur', to: 'Agra', km: 240, mins: 270, fare: 550 },
  { from: 'Agra', to: 'Jaipur', km: 240, mins: 270, fare: 550 },
];

// Daily departure slots per route (hour, minute, busIdx, fareMultiplier)
const DAILY_SLOTS: Array<{ hour: number; minute: number; busIdx: number; mult: number }> = [
  { hour: 6, minute: 30, busIdx: 5, mult: 0.85 },  // Morning Non-AC Seater
  { hour: 10, minute: 15, busIdx: 7, mult: 1.0 },  // Midday Electric AC Seater
  { hour: 15, minute: 0, busIdx: 0, mult: 1.2 },   // Afternoon Volvo Hybrid
  { hour: 21, minute: 30, busIdx: 1, mult: 1.35 }, // Night AC Sleeper
  { hour: 22, minute: 45, busIdx: 9, mult: 1.45 }, // Late Night SmartBus Sleeper
];

async function main() {
  console.log('🌱 Seeding YatraBus India database...');

  // 1. System Config (GST: 5% AC, 0% Non-AC)
  await prisma.systemConfig.upsert({
    where: { id: 1 },
    update: {},
    create: {
      id: 1,
      acGstPercent: 5.0,
      nonAcGstPercent: 0.0,
      seatHoldMinutes: 5,
      maxSeatsPerUser: 6,
      refundRulesJson: [
        { minHoursBefore: 24, percent: 90 },
        { minHoursBefore: 12, percent: 75 },
        { minHoursBefore: 6, percent: 50 },
        { minHoursBefore: 0, percent: 0 },
      ],
    },
  });

  // 2. Demo Users
  const adminHash = await bcrypt.hash('Admin@1234', 12);
  const passengerHash = await bcrypt.hash('Travel@1234', 12);

  await prisma.user.upsert({
    where: { email: 'admin@yatrabus.in' },
    update: {},
    create: {
      fullName: 'Vikram Deshmukh',
      email: 'admin@yatrabus.in',
      phone: '+919876543210',
      passwordHash: adminHash,
      role: Role.ADMIN,
      gender: Gender.MALE,
      city: 'Bengaluru',
    },
  });

  await prisma.user.upsert({
    where: { email: 'aarav@example.in' },
    update: {},
    create: {
      fullName: 'Aarav Sharma',
      email: 'aarav@example.in',
      phone: '+919845012345',
      passwordHash: passengerHash,
      role: Role.PASSENGER,
      gender: Gender.MALE,
      city: 'Bengaluru',
    },
  });

  await prisma.user.upsert({
    where: { email: 'priya@example.in' },
    update: {},
    create: {
      fullName: 'Priya Nair',
      email: 'priya@example.in',
      phone: '+919900154321',
      passwordHash: passengerHash,
      role: Role.PASSENGER,
      gender: Gender.FEMALE,
      city: 'Mumbai',
    },
  });

  // 3. Cities
  const cityMap = new Map<string, string>();
  for (const c of CITIES) {
    const city = await prisma.city.upsert({
      where: { name: c.name },
      update: { state: c.state, code: c.code },
      create: c,
    });
    cityMap.set(c.name, city.id);
  }

  // 4. Buses & Seat Templates
  const busIds: string[] = [];
  for (const b of BUSES) {
    const seatTemplates = generateSeats(b.layoutCode);
    const bus = await prisma.bus.upsert({
      where: { busNumber: b.busNumber },
      update: {},
      create: {
        operatorName: b.operatorName,
        busNumber: b.busNumber,
        busName: b.busName,
        acType: b.acType,
        category: b.category,
        layoutCode: b.layoutCode,
        totalSeats: seatTemplates.length,
        amenities: b.amenities,
        ratingAvg: b.ratingAvg,
        ratingCount: b.ratingCount,
      },
    });
    busIds.push(bus.id);

    const existingSeats = await prisma.busSeat.count({ where: { busId: bus.id } });
    if (existingSeats === 0) {
      await prisma.busSeat.createMany({
        data: seatTemplates.map((s) => ({
          busId: bus.id,
          ...s,
        })),
      });
    }
  }

  // 5. Routes & Boarding/Dropping Points
  const routes: Array<{ id: string; durationMins: number; baseFare: number; idx: number }> = [];
  for (let i = 0; i < ROUTE_DEFS.length; i++) {
    const def = ROUTE_DEFS[i];
    const sourceCityId = cityMap.get(def.from)!;
    const destCityId = cityMap.get(def.to)!;

    const route = await prisma.route.upsert({
      where: { sourceCityId_destCityId: { sourceCityId, destCityId } },
      update: {},
      create: {
        sourceCityId,
        destCityId,
        distanceKm: def.km,
        durationMins: def.mins,
        baseFare: def.fare,
      },
    });
    routes.push({ id: route.id, durationMins: def.mins, baseFare: def.fare, idx: i });

    const existingPoints = await prisma.routePoint.count({ where: { routeId: route.id } });
    if (existingPoints === 0) {
      const bPoints = CITY_POINTS[def.from] ?? [];
      const dPoints = CITY_POINTS[def.to] ?? [];
      await prisma.routePoint.createMany({
        data: [
          ...bPoints.map((p, idx) => ({
            routeId: route.id,
            type: PointType.BOARDING,
            name: p.name,
            landmark: p.landmark,
            offsetMins: idx * 20,
            sortOrder: idx,
          })),
          ...dPoints.map((p, idx) => ({
            routeId: route.id,
            type: PointType.DROPPING,
            name: p.name,
            landmark: p.landmark,
            offsetMins: (dPoints.length - 1 - idx) * 20,
            sortOrder: idx,
          })),
        ],
      });
    }
  }

  // 6. Rolling 30-day Schedules (idempotent check)
  const existingSchedules = await prisma.schedule.count();
  if (existingSchedules === 0) {
    const todayStr = getTodayISTDateString();
    const scheduleBatch: Array<{
      busId: string;
      routeId: string;
      departureAt: Date;
      arrivalAt: Date;
      baseFare: number;
      serviceDate: Date;
    }> = [];

    for (let dayOffset = 0; dayOffset < 30; dayOffset++) {
      const dateStr = addDaysToDateStr(todayStr, dayOffset);
      const serviceDate = new Date(`${dateStr}T00:00:00.000Z`);

      for (const route of routes) {
        // Assign 3 slots per route per day (varied across buses)
        const chosenSlots = [
          DAILY_SLOTS[route.idx % 2],
          DAILY_SLOTS[2],
          DAILY_SLOTS[3 + (route.idx % 2)],
        ];

        for (const slot of chosenSlots) {
          const busIndex = (slot.busIdx + route.idx) % busIds.length;
          const departureAt = istToUtcDate(dateStr, slot.hour, slot.minute);
          const arrivalAt = new Date(departureAt.getTime() + route.durationMins * 60 * 1000);
          const fare = Math.round((route.baseFare * slot.mult) / 10) * 10;

          scheduleBatch.push({
            busId: busIds[busIndex],
            routeId: route.id,
            departureAt,
            arrivalAt,
            baseFare: fare,
            serviceDate,
          });
        }
      }
    }

    // Insert in chunks of 500
    for (let i = 0; i < scheduleBatch.length; i += 500) {
      await prisma.schedule.createMany({
        data: scheduleBatch.slice(i, i + 500),
      });
    }
    console.log(`✅ Created ${scheduleBatch.length} schedules for the next 30 days (IST).`);
  } else {
    console.log(`ℹ️ Skipping schedules (already has ${existingSchedules} records).`);
  }

  console.log('✅ Seed complete!');
  console.log('   Admin Login:       admin@yatrabus.in  / Admin@1234');
  console.log('   Passenger 1 Login: aarav@example.in   / Travel@1234');
  console.log('   Passenger 2 Login: priya@example.in   / Travel@1234');
}

main()
  .catch((err) => {
    console.error('❌ Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
