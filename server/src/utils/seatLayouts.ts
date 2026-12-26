import { Deck, SeatType } from '@prisma/client';

export interface SeatTemplateItem {
  seatNumber: string;
  deck: Deck;
  seatType: SeatType;
  rowIndex: number;
  colIndex: number;
  isWindow: boolean;
  isLadiesOnly: boolean;
  priceOffset: number;
}

export function generateSeatLayout(layoutCode: string): SeatTemplateItem[] {
  const seats: SeatTemplateItem[] = [];

  if (layoutCode === '2+1_SLEEPER') {
    for (const deck of [Deck.LOWER, Deck.UPPER]) {
      const prefix = deck === Deck.LOWER ? 'L' : 'U';
      let num = 1;
      for (let row = 0; row < 5; row++) {
        seats.push({ seatNumber: `${prefix}${num++}`, deck, seatType: SeatType.SLEEPER, rowIndex: row, colIndex: 0, isWindow: true, isLadiesOnly: row === 0, priceOffset: deck === Deck.LOWER ? 100 : 0 });
        seats.push({ seatNumber: `${prefix}${num++}`, deck, seatType: SeatType.SLEEPER, rowIndex: row, colIndex: 2, isWindow: false, isLadiesOnly: false, priceOffset: deck === Deck.LOWER ? 50 : 0 });
        seats.push({ seatNumber: `${prefix}${num++}`, deck, seatType: SeatType.SLEEPER, rowIndex: row, colIndex: 3, isWindow: true, isLadiesOnly: false, priceOffset: deck === Deck.LOWER ? 50 : 0 });
      }
    }
  } else if (layoutCode === '2+2_SEATER') {
    for (let row = 0; row < 10; row++) {
      const letters = ['A', 'B', 'C', 'D'];
      const cols = [0, 1, 3, 4];
      for (let i = 0; i < 4; i++) {
        seats.push({ seatNumber: `${row + 1}${letters[i]}`, deck: Deck.LOWER, seatType: SeatType.SEATER, rowIndex: row, colIndex: cols[i], isWindow: i === 0 || i === 3, isLadiesOnly: row === 1 && (i === 0 || i === 1), priceOffset: i === 0 || i === 3 ? 20 : 0 });
      }
    }
  } else {
    let lNum = 1;
    for (let row = 0; row < 8; row++) {
      seats.push({ seatNumber: `L${lNum++}`, deck: Deck.LOWER, seatType: SeatType.SEATER, rowIndex: row, colIndex: 0, isWindow: true, isLadiesOnly: row === 0, priceOffset: 0 });
      seats.push({ seatNumber: `L${lNum++}`, deck: Deck.LOWER, seatType: SeatType.SEATER, rowIndex: row, colIndex: 2, isWindow: false, isLadiesOnly: false, priceOffset: 0 });
      seats.push({ seatNumber: `L${lNum++}`, deck: Deck.LOWER, seatType: SeatType.SEATER, rowIndex: row, colIndex: 3, isWindow: true, isLadiesOnly: false, priceOffset: 0 });
    }
    let uNum = 1;
    for (let row = 0; row < 4; row++) {
      seats.push({ seatNumber: `U${uNum++}`, deck: Deck.UPPER, seatType: SeatType.SLEEPER, rowIndex: row, colIndex: 0, isWindow: true, isLadiesOnly: row === 0, priceOffset: 150 });
      seats.push({ seatNumber: `U${uNum++}`, deck: Deck.UPPER, seatType: SeatType.SLEEPER, rowIndex: row, colIndex: 2, isWindow: false, isLadiesOnly: false, priceOffset: 120 });
      seats.push({ seatNumber: `U${uNum++}`, deck: Deck.UPPER, seatType: SeatType.SLEEPER, rowIndex: row, colIndex: 3, isWindow: true, isLadiesOnly: false, priceOffset: 120 });
    }
  }
  return seats;
}
