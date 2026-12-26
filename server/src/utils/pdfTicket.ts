import PDFDocument from 'pdfkit';
import QRCode from 'qrcode';
import { formatDateIST, formatINR, formatTimeIST } from './ist';

export interface TicketPdfData {
  pnr: string;
  status: string;
  operatorName: string;
  busName: string;
  busNumber: string;
  acType: 'AC' | 'NON_AC';
  category: string;
  fromCity: string;
  toCity: string;
  departureAt: Date;
  arrivalAt: Date;
  boardingName?: string | null;
  boardingLandmark?: string | null;
  droppingName?: string | null;
  droppingLandmark?: string | null;
  contactPhone: string;
  contactEmail: string;
  baseSubtotal: number;
  gstPercent: number;
  gstAmount: number;
  totalAmount: number;
  qrPayload: string;
  passengers: Array<{
    seatNumber: string;
    name: string;
    age: number;
    gender: string;
    seatFare: number;
  }>;
}

export async function generateTicketPdfBuffer(data: TicketPdfData): Promise<Buffer> {
  const qrBuffer = await QRCode.toBuffer(data.qrPayload, {
    width: 180,
    margin: 1,
    color: { dark: '#0f172a', light: '#ffffff' },
  });

  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 40 });
    const chunks: Buffer[] = [];

    doc.on('data', (chunk) => chunks.push(chunk as Buffer));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    // Header banner
    doc.rect(0, 0, doc.page.width, 102).fill('#6d28d9');
    doc.rect(0, 96, doc.page.width, 6).fill('#ec4899');
    doc.rect(0, 102, doc.page.width, 4).fill('#14b8a6');

    doc.fillColor('#ffffff').font('Helvetica-Bold').fontSize(24).text('YatraBus India', 40, 28);
    doc
      .font('Helvetica')
      .fontSize(11)
      .fillColor('#e9d5ff')
      .text('Confirmed E-Ticket & GST Tax Invoice (IST)', 40, 58);

    doc
      .font('Helvetica-Bold')
      .fontSize(12)
      .fillColor('#fde68a')
      .text(`PNR: ${data.pnr}`, 360, 34, { width: 195, align: 'right' });
    doc
      .font('Helvetica-Bold')
      .fontSize(10)
      .fillColor('#ffffff')
      .text(`STATUS: ${data.status}`, 360, 54, { width: 195, align: 'right' });

    // Route & QR top section
    const topY = 132;
    doc.fillColor('#0f172a').font('Helvetica-Bold').fontSize(18);
    doc.text(`${data.fromCity}  →  ${data.toCity}`, 40, topY);

    doc.font('Helvetica').fontSize(11).fillColor('#475569');
    doc.text(
      `Departure: ${formatDateIST(data.departureAt)} at ${formatTimeIST(data.departureAt)} IST`,
      40,
      topY + 28
    );
    doc.text(
      `Arrival:   ${formatDateIST(data.arrivalAt)} at ${formatTimeIST(data.arrivalAt)} IST`,
      40,
      topY + 46
    );
    doc.text(
      `Operator:  ${data.operatorName} (${data.busName}) • ${data.busNumber}`,
      40,
      topY + 68
    );
    doc.text(
      `Coach:     ${data.acType === 'AC' ? 'AC' : 'Non-AC'} ${data.category.replace('_', '-')}`,
      40,
      topY + 86
    );

    // Embedded QR box
    doc.roundedRect(415, topY - 4, 140, 140, 10).stroke('#cbd5e1');
    doc.image(qrBuffer, 427, topY + 6, { width: 116 });
    doc
      .font('Helvetica-Bold')
      .fontSize(8)
      .fillColor('#475569')
      .text('Scan at boarding', 415, topY + 123, { width: 140, align: 'center' });

    // Boarding & Dropping Points
    const ptsY = topY + 152;
    doc.roundedRect(40, ptsY, 250, 72, 8).fillAndStroke('#f8fafc', '#e2e8f0');
    doc.fillColor('#6d28d9').font('Helvetica-Bold').fontSize(10).text('BOARDING POINT', 54, ptsY + 12);
    doc
      .fillColor('#0f172a')
      .font('Helvetica-Bold')
      .fontSize(11)
      .text(data.boardingName || 'See route details', 54, ptsY + 28, { width: 222 });
    doc
      .fillColor('#64748b')
      .font('Helvetica')
      .fontSize(9)
      .text(data.boardingLandmark || '', 54, ptsY + 46, { width: 222 });

    doc.roundedRect(305, ptsY, 250, 72, 8).fillAndStroke('#f8fafc', '#e2e8f0');
    doc.fillColor('#0d9488').font('Helvetica-Bold').fontSize(10).text('DROPPING POINT', 319, ptsY + 12);
    doc
      .fillColor('#0f172a')
      .font('Helvetica-Bold')
      .fontSize(11)
      .text(data.droppingName || 'See route details', 319, ptsY + 28, { width: 222 });
    doc
      .fillColor('#64748b')
      .font('Helvetica')
      .fontSize(9)
      .text(data.droppingLandmark || '', 319, ptsY + 46, { width: 222 });

    // Passenger Table
    let y = ptsY + 96;
    doc.fillColor('#0f172a').font('Helvetica-Bold').fontSize(12).text('Passenger Details', 40, y);
    y += 20;

    doc.rect(40, y, 515, 24).fill('#f1f5f9');
    doc.fillColor('#334155').font('Helvetica-Bold').fontSize(9);
    doc.text('SEAT', 52, y + 7);
    doc.text('PASSENGER NAME', 115, y + 7);
    doc.text('AGE', 330, y + 7);
    doc.text('GENDER', 385, y + 7);
    doc.text('FARE (INR)', 465, y + 7, { width: 78, align: 'right' });
    y += 24;

    doc.font('Helvetica').fontSize(10).fillColor('#0f172a');
    for (const p of data.passengers) {
      doc.rect(40, y, 515, 24).stroke('#e2e8f0');
      doc.font('Helvetica-Bold').text(p.seatNumber, 52, y + 7);
      doc.font('Helvetica').text(p.name, 115, y + 7, { width: 200 });
      doc.text(String(p.age), 330, y + 7);
      doc.text(p.gender, 385, y + 7);
      doc.text(formatINR(p.seatFare, true), 465, y + 7, { width: 78, align: 'right' });
      y += 24;
    }

    // Fare & GST Summary
    y += 18;
    doc.roundedRect(305, y, 250, 96, 8).fillAndStroke('#faf5ff', '#ddd6fe');
    doc.fillColor('#475569').font('Helvetica').fontSize(10);
    doc.text('Base Fare Subtotal', 320, y + 14);
    doc.text(formatINR(data.baseSubtotal, true), 455, y + 14, { width: 85, align: 'right' });
    doc.text(`GST (${data.gstPercent}% ${data.acType === 'AC' ? 'AC' : 'Non-AC'})`, 320, y + 34);
    doc.text(formatINR(data.gstAmount, true), 455, y + 34, { width: 85, align: 'right' });
    doc.moveTo(320, y + 56).lineTo(540, y + 56).stroke('#c4b5fd');
    doc.fillColor('#5b21b6').font('Helvetica-Bold').fontSize(13);
    doc.text('Total Paid', 320, y + 66);
    doc.text(formatINR(data.totalAmount, true), 440, y + 66, { width: 100, align: 'right' });

    // Contact Info & Policy Footer
    doc.fillColor('#475569').font('Helvetica').fontSize(9);
    doc.text(`Contact Mobile: ${data.contactPhone}`, 40, y + 14);
    doc.text(`Contact Email:  ${data.contactEmail}`, 40, y + 30);
    doc
      .fillColor('#64748b')
      .fontSize(8)
      .text(
        'Cancellation Policy: ≥24h before departure: 90% refund • 12–24h: 75% • 6–12h: 50% • <6h: 0%. Carry a valid photo ID during travel.',
        40,
        y + 56,
        { width: 245 }
      );

    doc
      .fontSize(8)
      .fillColor('#94a3b8')
      .text(
        'This is a computer-generated GST ticket from YatraBus India (Test Mode). All times are in IST (Asia/Kolkata).',
        40,
        doc.page.height - 52,
        { width: 515, align: 'center' }
      );

    doc.end();
  });
}
