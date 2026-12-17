import { NextRequest, NextResponse } from 'next/server';
import { CareerService } from '@/server/services/career.service';
import { createCareerSchema } from '@/lib/validation';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const saves = await CareerService.listCareers();
    return NextResponse.json({ saves });
  } catch (err: any) {
    return NextResponse.json(
      { error: err.message || 'Failed to list career saves.' },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const validated = createCareerSchema.parse(body);

    const result = await CareerService.createCareer(validated);

    return NextResponse.json(result, { status: 201 });
  } catch (err: any) {
    if (err.name === 'ZodError') {
      return NextResponse.json(
        { error: 'Validation Error', details: err.errors },
        { status: 400 }
      );
    }
    return NextResponse.json(
      { error: err.message || 'Failed to create career save.' },
      { status: 500 }
    );
  }
}
