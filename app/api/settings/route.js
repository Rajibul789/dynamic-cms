export const dynamic = 'force-dynamic';

import { NextResponse }                                            from 'next/server';
import { requireAuthOrRespond, enforceSameOrigin, getAuthPayload } from '@/lib/auth/middleware';

function normalizeSettings(s) {
  return {
    id:           s.id,
    siteName:     s.siteName,
    logoUrl:      s.logoUrl ?? '',
    primaryColor: s.primaryColor,
    socialLinks:  s.socialLinksJson,
    contactEmail: s.contactEmail ?? '',
    footerText:   s.footerText   ?? '',
    updatedAt:    s.updatedAt.toISOString(),
    _backendMode: process.env.NEXT_PUBLIC_BACKEND_MODE,
  };
}

export async function GET(req) {
  const corsErr = enforceSameOrigin(req);
  if (corsErr) return corsErr;

  const guard = await requireAuthOrRespond(req);
  if (guard) return guard;

  const { default: prisma } = await import('@/lib/prisma/client');

  // Upsert: create the default settings row if it doesn't exist yet
  const settings = await prisma.settings.upsert({
    where:  { id: 1 },
    create: {
      id:             1,
      siteName:       'My Site',
      primaryColor:   '#3B82F6',
      socialLinksJson: {},
    },
    update: {},
  });

  return NextResponse.json(normalizeSettings(settings));
}

export async function PUT(req) {
  const corsErr = enforceSameOrigin(req);
  if (corsErr) return corsErr;

  const guard = await requireAuthOrRespond(req);
  if (guard) return guard;

  const payload = await getAuthPayload(req);

  let body;
  try { body = await req.json(); }
  catch { return NextResponse.json({ message: 'Invalid JSON body' }, { status: 400 }); }

  const { default: prisma } = await import('@/lib/prisma/client');

  const before = await prisma.settings.findUnique({ where: { id: 1 } });

  const updated = await prisma.settings.upsert({
    where:  { id: 1 },
    create: {
      id:              1,
      siteName:        body.siteName     ?? 'My Site',
      logoUrl:         body.logoUrl      ?? null,
      primaryColor:    body.primaryColor ?? '#3B82F6',
      socialLinksJson: body.socialLinks  ?? {},
      contactEmail:    body.contactEmail ?? null,
      footerText:      body.footerText   ?? null,
    },
    update: {
      siteName:        body.siteName,
      logoUrl:         body.logoUrl      ?? null,
      primaryColor:    body.primaryColor ?? '#3B82F6',
      socialLinksJson: body.socialLinks  ?? {},
      contactEmail:    body.contactEmail ?? null,
      footerText:      body.footerText   ?? null,
    },
  });

  await prisma.auditLog.create({
    data: {
      adminId:    payload.uid,
      action:     'update',
      collection: 'settings',
      documentId: '1',
      beforeJson: before ? { siteName: before.siteName } : null,
      afterJson:  { siteName: updated.siteName },
    },
  });

  return NextResponse.json(normalizeSettings(updated));
}