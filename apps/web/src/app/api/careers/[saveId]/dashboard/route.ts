import { NextRequest, NextResponse } from 'next/server';
import { DashboardService } from '@/server/services/dashboard.service';

export const dynamic = 'force-dynamic';

export async function GET(
  _request: NextRequest,
  { params }: { params: { saveId: string } }
) {
  try {
    const { saveId } = params;
    const dashboardData = await DashboardService.getDashboardData(saveId);

    return NextResponse.json(dashboardData);
  } catch (err: any) {
    const status = err.message?.includes('not found') ? 404 : 500;
    return NextResponse.json(
      { error: err.message || 'Failed to retrieve dashboard data.' },
      { status }
    );
  }
}
