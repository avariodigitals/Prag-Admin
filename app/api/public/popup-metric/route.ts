import { NextRequest, NextResponse } from 'next/server';
import { updateB2BAdminStore } from '@/lib/b2bAdminStore';

export async function POST(request: NextRequest) {
  let body: { event?: unknown; site?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  if (body.site !== 'b2b' && body.site !== 'b2c') {
    return NextResponse.json({ error: 'Unsupported popup site' }, { status: 400 });
  }

  let field: 'impressions' | 'clicks' | 'dismissals' | 'optOuts';
  switch (body.event) {
    case 'impression':
      field = 'impressions';
      break;
    case 'click':
      field = 'clicks';
      break;
    case 'dismiss':
      field = 'dismissals';
      break;
    case 'opt_out':
      field = 'optOuts';
      break;
    default:
      return NextResponse.json({ error: 'Unsupported popup metric event' }, { status: 400 });
  }

  try {
    await updateB2BAdminStore((current) => {
      const metricKey = body.site === 'b2b' ? 'popupMetrics' : 'b2cPopupMetrics';
      const metrics = current[metricKey];
      return {
        ...current,
        [metricKey]: { ...metrics, [field]: metrics[field] + 1 },
      };
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error('Failed to record popup metric', error);
    return NextResponse.json({ error: 'Failed to record popup metric' }, { status: 500 });
  }
}
