import { NextResponse } from 'next/server';
import { FinancesService } from '@/server/services/finances.service';
import { handlePhase7ApiError } from '../_phase7Error';

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ saveId: string }> }
) {
  try {
    const { saveId } = await params;
    const data = await FinancesService.getFinancesOverview(saveId);
    return NextResponse.json(data);
  } catch (error: any) {
    return handlePhase7ApiError(error, 'Failed to fetch finances overview.');
  }
}

export async function POST(
  req: Request,
  { params }: { params: Promise<{ saveId: string }> }
) {
  try {
    const { saveId } = await params;
    const body = await req.json();
    const data = await FinancesService.updateTicketPricing(saveId, {
      ticketPriceEur: Number(body.ticketPriceEur),
      expectedVersion: body.expectedVersion !== undefined ? Number(body.expectedVersion) : undefined,
    });
    return NextResponse.json(data);
  } catch (error: any) {
    return handlePhase7ApiError(error, 'Failed to update ticket pricing.');
  }
}
