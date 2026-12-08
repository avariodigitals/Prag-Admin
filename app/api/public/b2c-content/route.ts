import { NextResponse } from 'next/server';
import { readB2CPages } from '@/lib/adminStore';
import { readB2BAdminStore } from '@/lib/b2bAdminStore';

export const dynamic = 'force-dynamic';
export const revalidate = 60;

export async function GET() {
  try {
    const pages = await readB2CPages();
    let popup;
    try {
      const b2bStore = await readB2BAdminStore();
      popup = b2bStore.settings.b2cPopup;
    } catch (error) {
      console.error('Failed to read B2C popup settings:', error);
    }
    return NextResponse.json(
      { pages, popup, updatedAt: new Date().toISOString() },
      {
        headers: {
          'Cache-Control': 's-maxage=60, stale-while-revalidate=300',
          'X-B2C-Content-Source': 'wordpress',
        },
      },
    );
  } catch (error) {
    console.error('Failed to read B2C content:', error);
    return NextResponse.json(
      { pages: [], error: 'Unable to fetch B2C content.' },
      { status: 500 },
    );
  }
}
